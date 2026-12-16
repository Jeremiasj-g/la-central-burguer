-- QA reversible. Usa un administrador activo existente, sin modificar sus datos.
begin;
select set_config('qa.admin',(select ur.user_id::text from public.user_roles ur join public.roles r on r.id=ur.role_id join public.profiles p on p.id=ur.user_id where lower(r.code)='admin' and r.active and p.active and p.archived_at is null limit 1),true);
select set_config('qa.nonadmin',(select p.id::text from public.profiles p where p.active and p.archived_at is null and not exists(select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and lower(r.code)='admin' and r.active) limit 1),true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('qa.admin'),true);
do $$
declare
  owner uuid:=auth.uid(); cid uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
  diagnostic jsonb:='{"version":1,"model":"gemini-test","contextTurns":0,"durationMs":123,"firstTextMs":null,"terminalCode":"provider_unavailable","attempts":[{"durationMs":123,"firstTextMs":null,"finishReason":null,"providerFinishReason":null,"errorCode":"provider_unavailable","httpStatus":503,"providerStatus":"UNAVAILABLE","networkCode":null,"inputTokens":null,"outputTokens":null}]}';
begin
  if owner is null then raise exception 'Falta admin QA'; end if;
  perform public.assistant_begin_turn(owner,cid,u,a,null,0,'QA sintético');
  begin
    perform public.assistant_finish_turn_diagnostic(owner,cid,a,'','error','Fallo',diagnostic||'{"prompt":"no permitido"}');
    raise exception 'Se aceptó un campo desconocido';
  exception when invalid_parameter_value then null; end;
  if not exists(select 1 from public.assistant_messages where id=a and status='pending') then raise exception 'Cierre parcial'; end if;
  perform public.assistant_finish_turn_diagnostic(owner,cid,a,'','error','Fallo',diagnostic);
  perform public.assistant_finish_turn_diagnostic(owner,cid,a,'','error','Fallo',diagnostic);
  if not exists(select 1 from public.assistant_messages where id=a and status='error' and metadata->'diagnostics'=diagnostic) then raise exception 'Diagnóstico no guardado'; end if;
  begin
    perform public.assistant_finish_turn_diagnostic(owner,cid,a,'','error','Otro',diagnostic);
    raise exception 'Se permitió sobrescribir el cierre';
  exception when serialization_failure then null; end;
  perform set_config('qa.conversation',cid::text,true);
  perform set_config('qa.message',a::text,true);
  perform set_config('qa.diagnostic',diagnostic::text,true);
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.nonadmin'),true);
do $$
begin
  if auth.uid() is null then raise exception 'Falta no admin QA'; end if;
  if exists(select 1 from public.assistant_messages where id=current_setting('qa.message')::uuid) then raise exception 'Diagnóstico ajeno visible'; end if;
  begin
    perform public.assistant_finish_turn_diagnostic(auth.uid(),current_setting('qa.conversation')::uuid,current_setting('qa.message')::uuid,'','error','Fallo',current_setting('qa.diagnostic')::jsonb);
    raise exception 'Cierre no autorizado';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select not has_function_privilege('anon','public.assistant_finish_turn_diagnostic(uuid,uuid,uuid,text,text,text,jsonb)','execute') as anon_denied;
rollback;

-- Sólo desarrollo. Todas las filas de QA se revierten.
begin;
do $$
declare
  owner uuid;
  other_id uuid;
  cid uuid:=gen_random_uuid();
  msg uuid:=gen_random_uuid();
  second uuid:=gen_random_uuid();
  diagnostic jsonb:='{"version":1,"model":"gemini-test","contextTurns":0,"durationMs":456,"firstTextMs":10,"terminalCode":null,"attempts":[{"durationMs":456,"firstTextMs":10,"finishReason":"stop","providerFinishReason":"STOP","errorCode":null,"httpStatus":null,"providerStatus":null,"networkCode":null,"inputTokens":12,"outputTokens":8}]}';
  failed jsonb;
begin
  select p.id into owner from public.profiles p where p.active and p.archived_at is null and exists(
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and r.code='admin' and r.active) limit 1;
  select p.id into other_id from public.profiles p where p.active and p.archived_at is null and p.id<>owner limit 1;
  if owner is null or other_id is null then raise exception 'Faltan usuarios QA'; end if;
  perform set_config('request.jwt.claim.sub',owner::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner,'role','authenticated')::text,true);
  set local role authenticated;
  perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),msg,null,0,'QA acciones uso');
  begin
    perform public.assistant_manage_conversation(owner,cid,'archive');
    raise exception 'Archivado durante generación permitido';
  exception when serialization_failure then null; end;
  begin
    perform public.assistant_finish_turn_usage(owner,cid,msg,'QA','completed',null,diagnostic);
    raise exception 'Cliente puede escribir consumo';
  exception when insufficient_privilege then null; end;

  reset role;
  set local role service_role;
  begin
    perform public.assistant_finish_turn_usage(other_id,cid,msg,'QA','completed',null,diagnostic);
    raise exception 'Propietario distinto aceptado';
  exception when insufficient_privilege then null; end;
  perform public.assistant_finish_turn_usage(owner,cid,msg,'QA','completed',null,diagnostic);
  perform public.assistant_finish_turn_usage(owner,cid,msg,'QA','completed',null,diagnostic);
  if not exists(select 1 from public.assistant_usage where message_id=msg and input_tokens=12 and output_tokens=8 and duration_ms=456 and status='completed') then
    raise exception 'Métrica de éxito incorrecta';
  end if;
  if (select count(*) from public.assistant_usage where message_id=msg)<>1 then raise exception 'Métrica duplicada'; end if;
  reset role;
  set local role authenticated;
  perform public.assistant_manage_conversation(owner,cid,'pin');
  perform public.assistant_manage_conversation(owner,cid,'pin');
  if not exists(select 1 from public.assistant_list_history(owner,'QA acciones uso') where id=cid and pinned) then raise exception 'Fijado ausente'; end if;
  perform public.assistant_manage_conversation(owner,cid,'unpin');
  perform public.assistant_manage_conversation(owner,cid,'rename','QA título renovado');
  perform public.assistant_manage_conversation(owner,cid,'pin');
  perform public.assistant_manage_conversation(owner,cid,'archive');
  if exists(select 1 from public.assistant_list_history(owner,'QA título renovado') where id=cid)
    or not exists(select 1 from public.assistant_list_history(owner,'qa titulo renovado',p_archived=>true) where id=cid and not pinned)
    or not exists(select 1 from public.assistant_messages where id=msg and status='completed')
    or not exists(select 1 from public.assistant_usage where message_id=msg)
  then raise exception 'Archivado perdió datos o aparece en activos'; end if;
  begin
    perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),gen_random_uuid(),msg,2,'QA bloqueado');
    raise exception 'Generación en archivado permitida';
  exception when insufficient_privilege then null; end;
  perform public.assistant_manage_conversation(owner,cid,'restore');
  if not exists(select 1 from public.assistant_list_history(owner,'qa titulo renovado') where id=cid and not pinned) then raise exception 'Restaurar falló'; end if;
  perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),second,msg,2,'QA parcial');
  reset role;
  set local role service_role;
  failed:=jsonb_set(diagnostic,'{attempts,0,inputTokens}','null'::jsonb);
  failed:=jsonb_set(failed,'{attempts,0,outputTokens}','null'::jsonb);
  perform public.assistant_finish_turn_usage(owner,cid,second,'parcial','interrupted','Detenido',failed);
  if not exists(select 1 from public.assistant_usage where message_id=second and input_tokens is null and output_tokens is null and status='interrupted') then raise exception 'Uso desconocido no preservado'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',other_id,'role','authenticated')::text,true);
  set local role authenticated;
  begin
    perform public.assistant_manage_conversation(other_id,cid,'delete');
    raise exception 'Borrado ajeno permitido';
  exception when insufficient_privilege then null; end;
  if exists(select 1 from public.assistant_usage where message_id=msg) then raise exception 'Consumo ajeno visible'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',owner::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner,'role','authenticated')::text,true);
  set local role authenticated;
  perform public.assistant_manage_conversation(owner,cid,'delete');
  reset role;
  if exists(select 1 from public.assistant_conversations where id=cid) or exists(select 1 from public.assistant_usage where message_id in (msg,second)) then raise exception 'Borrado incompleto'; end if;
  if has_function_privilege('anon','public.assistant_manage_conversation(uuid,uuid,text,text)','execute')
     or has_function_privilege('authenticated','public.assistant_finish_turn_usage(uuid,uuid,uuid,text,text,text,jsonb)','execute')
     or has_function_privilege('anon','public.assistant_finish_turn_usage(uuid,uuid,uuid,text,text,text,jsonb)','execute')
  then raise exception 'Permisos excesivos'; end if;
end $$;
select 'assistant_history_actions_usage: OK' as result;
rollback;

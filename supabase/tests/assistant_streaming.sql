-- QA bajo roles reales, sin conservar datos sintéticos.
begin;
select set_config('qa.admin',(select ur.user_id::text from public.user_roles ur join public.roles r on r.id=ur.role_id join public.profiles p on p.id=ur.user_id where lower(r.code)='admin' and r.active and p.active and p.archived_at is null limit 1),true);
select set_config('qa.nonadmin',(select p.id::text from public.profiles p where p.active and p.archived_at is null and not exists(select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and lower(r.code)='admin' and r.active) limit 1),true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('qa.admin'),true);
do $$
declare
  owner uuid:=auth.uid(); cid uuid:=gen_random_uuid(); u uuid; a uuid; tail uuid;
  h jsonb; i integer;
begin
  if owner is null then raise exception 'Falta admin QA'; end if;
  for i in 0..7 loop
    u:=gen_random_uuid(); a:=gen_random_uuid();
    h:=public.assistant_begin_turn(owner,cid,u,a,tail,i*2,'Pregunta '||i);
    if i=0 and h<>'[]' then raise exception 'Contexto nuevo no vacío'; end if;
    if i=7 and (jsonb_array_length(h)<>6 or h->0->>'question'<>'Pregunta 0' or h->5->>'question'<>'Pregunta 6') then
      -- Turno 1 interrumpido: quedan seis completos.
      raise exception 'Contexto incorrecto: %',h;
    end if;
    if not exists(select 1 from public.assistant_messages where id=a and status='pending') then raise exception 'Falta pendiente'; end if;
    begin
      perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),gen_random_uuid(),a,i*2+2,'No permitido');
      raise exception 'Aceptó concurrencia';
    exception when serialization_failure then null; end;
    if i=1 then
      perform public.assistant_finish_turn(owner,cid,a,'Parcial','interrupted','Detenida');
    else
      perform public.assistant_finish_turn(owner,cid,a,'Respuesta '||i,'completed',null);
      perform public.assistant_finish_turn(owner,cid,a,'Respuesta '||i,'completed',null);
    end if;
    tail:=a;
  end loop;
  u:=gen_random_uuid();a:=gen_random_uuid();
  h:=public.assistant_begin_turn(owner,cid,u,a,tail,4,'Editado');
  if jsonb_array_length(h)<>1 or h->0->>'question'<>'Pregunta 0' then raise exception 'Contexto de edición incorrecto'; end if;
  begin
    perform public.assistant_finish_turn(owner,cid,tail,'Tarde','completed',null);
    raise exception 'Aceptó cierre obsoleto';
  exception when serialization_failure then null; end;
  perform public.assistant_finish_turn(owner,cid,a,'','error','Fallo QA');
  if (select count(*) from public.assistant_messages where conversation_id=cid)<>6 then raise exception 'Sufijo incorrecto'; end if;
  perform set_config('qa.conversation',cid::text,true);
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.nonadmin'),true);
do $$
begin
  if auth.uid() is null then raise exception 'Falta no admin QA'; end if;
  if exists(select 1 from public.assistant_conversations where id=current_setting('qa.conversation')::uuid) then raise exception 'Acceso indebido'; end if;
  begin
    perform public.assistant_begin_turn(auth.uid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),null,0,'No permitido');
    raise exception 'No admin creó chat';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select not has_function_privilege('anon','public.assistant_begin_turn(uuid,uuid,uuid,uuid,uuid,integer,text)','execute') as anon_denied,
 not has_function_privilege('authenticated','public.assistant_save_turn(uuid,uuid,uuid,uuid,uuid,integer,text,text,text,text)','execute') as legacy_denied;
rollback;

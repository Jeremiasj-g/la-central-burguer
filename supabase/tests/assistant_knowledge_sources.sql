-- Sólo desarrollo. No deja datos de prueba.
begin;
do $$
declare
  owner uuid;
  other_id uuid;
  cid uuid:=gen_random_uuid();
  msg uuid:=gen_random_uuid();
  second uuid:=gen_random_uuid();
  diagnostic jsonb:='{"version":1,"model":"gemini-test","contextTurns":0,"durationMs":456,"firstTextMs":10,"terminalCode":null,"attempts":[{"durationMs":456,"firstTextMs":10,"finishReason":"stop","providerFinishReason":"STOP","errorCode":null,"httpStatus":null,"providerStatus":null,"networkCode":null,"inputTokens":12,"outputTokens":8}]}';
  sources jsonb:='[{"id":"demo-recetas-01","title":"Receta ficticia","version":1,"classification":"synthetic","source":"Guía de ensayo","content":"Contenido de prueba"}]';
begin
  select p.id into owner from public.profiles p where p.active and p.archived_at is null and exists(
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and r.code='admin' and r.active) limit 1;
  select p.id into other_id from public.profiles p where p.active and p.archived_at is null and p.id<>owner limit 1;
  if owner is null or other_id is null then raise exception 'Faltan usuarios QA'; end if;
  perform set_config('request.jwt.claim.sub',owner::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner,'role','authenticated')::text,true);
  set local role authenticated;
  perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),msg,null,0,'QA conocimiento');
  begin
    perform public.assistant_finish_turn_knowledge(owner,cid,msg,'QA','completed',null,diagnostic,sources);
    raise exception 'Cliente puede confirmar fuentes';
  exception when insufficient_privilege then null; end;
  begin
    update public.assistant_messages set knowledge_sources=sources where id=msg;
    raise exception 'Cliente puede editar fuentes';
  exception when insufficient_privilege then null; end;

  reset role;
  set local role service_role;
  begin
    perform public.assistant_finish_turn_knowledge(other_id,cid,msg,'QA','completed',null,diagnostic,sources);
    raise exception 'Propietario inválido aceptado';
  exception when insufficient_privilege then null; end;
  begin
    perform public.assistant_finish_turn_knowledge(owner,cid,msg,'QA','completed',null,diagnostic,sources||sources);
    raise exception 'Fuentes duplicadas aceptadas';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.assistant_finish_turn_knowledge(owner,cid,msg,'QA','completed',null,diagnostic,jsonb_set(sources,'{0,classification}','"private"'));
    raise exception 'Fuente no sintética aceptada';
  exception when invalid_parameter_value then null; end;
  if not exists(select 1 from public.assistant_messages where id=msg and status='pending' and knowledge_sources is null)
    or exists(select 1 from public.assistant_usage where message_id=msg) then raise exception 'Fallo dejó datos parciales'; end if;

  perform public.assistant_finish_turn_knowledge(owner,cid,msg,'QA','completed',null,diagnostic,sources);
  perform public.assistant_finish_turn_knowledge(owner,cid,msg,'QA','completed',null,diagnostic,sources);
  begin
    perform public.assistant_finish_turn_knowledge(owner,cid,msg,'QA','completed',null,diagnostic,jsonb_set(sources,'{0,version}','2'));
    raise exception 'Se permitió reemplazar una instantánea confirmada';
  exception when serialization_failure then null; end;
  if not exists(select 1 from public.assistant_messages where id=msg and status='completed' and knowledge_sources=sources)
     or (select count(*) from public.assistant_usage where message_id=msg)<>1 then raise exception 'Cierre o consumo inválido'; end if;
  reset role;
  set local role authenticated;
  if not exists(select 1 from public.assistant_messages where id=msg and knowledge_sources=sources) then raise exception 'Propietario no recupera fuentes'; end if;
  begin
    update public.assistant_messages set parts='[{"type":"text","text":"alterado"}]' where id=msg;
    raise exception 'Se pudo alterar respuesta con referencias';
  exception when serialization_failure then null; end;
  perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),second,msg,2,'QA sin conocimiento');
  reset role;
  set local role service_role;
  perform public.assistant_finish_turn_knowledge(owner,cid,second,'QA sin fuentes','completed',null,diagnostic,'[]');
  if not exists(select 1 from public.assistant_messages where id=second and knowledge_sources='[]'::jsonb) then raise exception 'No se guardó ausencia de fuentes'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',other_id,'role','authenticated')::text,true);
  set local role authenticated;
  if exists(select 1 from public.assistant_messages where id=msg) then raise exception 'Otro usuario puede ver fuentes'; end if;
  reset role;
  if has_function_privilege('anon','public.assistant_finish_turn_knowledge(uuid,uuid,uuid,text,text,text,jsonb,jsonb)','execute')
     or has_function_privilege('authenticated','public.assistant_finish_turn_knowledge(uuid,uuid,uuid,text,text,text,jsonb,jsonb)','execute')
     or has_column_privilege('authenticated','public.assistant_messages','knowledge_sources','UPDATE')
     or has_column_privilege('authenticated','public.assistant_messages','knowledge_sources','INSERT') then
    raise exception 'Permisos excesivos';
  end if;
end $$;
select 'assistant_knowledge_sources: OK' as result;
rollback;

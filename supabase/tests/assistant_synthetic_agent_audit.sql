-- DEV only. Fictitious turn and rollback; no real result data.
begin;
do $$
declare
 owner uuid;
 other_id uuid;
 cid uuid:=gen_random_uuid();
 private_cid uuid:=gen_random_uuid();
 private_msg uuid:=gen_random_uuid();
 msg uuid:=gen_random_uuid();
 diagnostic jsonb:='{"version":1,"model":"gemini-test","contextTurns":0,"durationMs":100,"firstTextMs":10,"terminalCode":null,"attempts":[{"durationMs":100,"firstTextMs":10,"finishReason":"stop","providerFinishReason":"STOP","errorCode":null,"httpStatus":null,"providerStatus":null,"networkCode":null,"inputTokens":12,"outputTokens":8}]}';
 audit jsonb:='[{"classification":"synthetic-agent-v2"},{"name":"Ingredientes","detail":"Catálogo vigente","durationMs":12,"outcome":"completed"}]';
begin
 select p.id into owner from public.profiles p where p.active and p.archived_at is null and exists(
 select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and r.code='admin' and r.active) limit 1;
 select p.id into other_id from public.profiles p where p.active and p.id<>owner limit 1;
 if owner is null or other_id is null then raise exception 'Faltan usuarios QA'; end if;
 perform set_config('request.jwt.claim.sub',owner::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',owner,'role','authenticated')::text,true);
 set local role authenticated;
 perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),msg,null,0,'QA ficticio agente');
 begin
   perform public.assistant_finish_synthetic_agent_turn(owner,cid,msg,'QA','completed',null,diagnostic,'[]',audit);
   raise exception 'Cliente puede cerrar el agente';
 exception when insufficient_privilege then null; end;
 reset role;
 set local role service_role;
 begin
   perform public.assistant_finish_synthetic_agent_turn(other_id,cid,msg,'QA','completed',null,diagnostic,'[]',audit);
   raise exception 'Propietario inválido';
 exception when insufficient_privilege then null; end;
 begin
   perform public.assistant_finish_synthetic_agent_turn(owner,cid,msg,'QA','completed',null,diagnostic,'[]','[]');
   raise exception 'Auditoría inválida aceptada';
 exception when invalid_parameter_value then null; end;
 perform public.assistant_finish_synthetic_agent_turn(owner,cid,msg,'QA','completed',null,diagnostic,'[]',audit);
 perform public.assistant_finish_synthetic_agent_turn(owner,cid,msg,'QA','completed',null,diagnostic,'[]',audit);
 if not exists(select 1 from public.assistant_messages where id=msg and status='completed' and tool_invocations=audit)
   or (select count(*) from public.assistant_usage where message_id=msg)<>1 then raise exception 'Cierre o consumo inválido'; end if;
 begin
   perform public.assistant_finish_synthetic_agent_turn(owner,cid,msg,'QA','completed',null,diagnostic,'[]','[{"classification":"synthetic-agent-v2"}]');
   raise exception 'Se cambió auditoría';
 exception when serialization_failure then null; end;
 reset role;
 set local role authenticated;
 perform public.assistant_begin_turn_routed(owner,private_cid,gen_random_uuid(),private_msg,null,0,'QA privado',true);
 reset role;
 set local role service_role;
 begin
   perform public.assistant_finish_synthetic_agent_turn(owner,private_cid,private_msg,'QA','completed',null,diagnostic,'[]',audit);
   raise exception 'Se permite cerrar una conversación privada como ficticia';
 exception when insufficient_privilege then null; end;
 reset role;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',other_id,'role','authenticated')::text,true);
 set local role authenticated;
 if exists(select 1 from public.assistant_messages where id=msg) then raise exception 'Otro usuario ve el agente'; end if;
 reset role;
end $$;
select 'assistant_synthetic_agent_audit: OK' as result;
rollback;

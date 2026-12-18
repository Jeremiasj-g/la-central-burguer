-- DEV only. All test data rolls back.
begin;
do $$
declare
  owner uuid;
  other_id uuid;
  cid uuid:=gen_random_uuid();
  msg uuid:=gen_random_uuid();
  second uuid:=gen_random_uuid();
  diagnostic jsonb:='{"version":1,"model":"gemini-test","contextTurns":0,"durationMs":456,"firstTextMs":10,"terminalCode":null,"attempts":[{"durationMs":456,"firstTextMs":10,"finishReason":"stop","providerFinishReason":"STOP","errorCode":null,"httpStatus":null,"providerStatus":null,"networkCode":null,"inputTokens":12,"outputTokens":8}]}';
  audit jsonb:='[{"name":"getSalesSummary","outcome":"completed","durationMs":12,"result":{"source":"synthetic-business-v1","classification":"synthetic","currency":"ARS","criteria":"Solo pedidos ficticios completados; fechas inclusivas.","period":{"from":"2026-12-01","to":"2026-12-31"},"orderCount":15,"customerCount":12,"totalAmountArs":788500}},{"name":"getTopCustomers","outcome":"denied","durationMs":1,"result":null}]';
  malformed jsonb;
  ranking jsonb:='{"name":"getTopCustomers","outcome":"completed","durationMs":4,"result":{"source":"synthetic-business-v1","classification":"synthetic","currency":"ARS","criteria":"Solo pedidos ficticios completados; fechas inclusivas.","period":{"from":"2026-12-01","to":"2026-12-31"},"metric":"amount","limit":1,"matchingCustomers":12,"rows":[{"customer":"Cliente ficticio 01","amountArs":122500,"orderCount":2}]}}';
begin
  select p.id into owner from public.profiles p where p.active and p.archived_at is null and exists(
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and r.code='admin' and r.active) limit 1;
  select p.id into other_id from public.profiles p where p.active and p.archived_at is null and p.id<>owner limit 1;
  if owner is null or other_id is null then raise exception 'Faltan usuarios QA'; end if;
  audit:=audit||jsonb_build_array(ranking);
  perform set_config('request.jwt.claim.sub',owner::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',owner,'role','authenticated')::text,true);
  set local role authenticated;
  perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),msg,null,0,'QA herramientas ficticias');
  begin
    perform public.assistant_finish_turn_tools(owner,cid,msg,'QA','completed',null,diagnostic,'[]',audit);
    raise exception 'Cliente puede confirmar auditoría';
  exception when insufficient_privilege then null; end;
  begin
    update public.assistant_messages set tool_invocations=audit where id=msg;
    raise exception 'Cliente puede editar auditoría';
  exception when insufficient_privilege then null; end;
  reset role;
  set local role service_role;
  begin
    perform public.assistant_finish_turn_tools(other_id,cid,msg,'QA','completed',null,diagnostic,'[]',audit);
    raise exception 'Propietario inválido aceptado';
  exception when insufficient_privilege then null; end;
  foreach malformed in array array[
    audit||audit,
    jsonb_set(audit,'{0,result,classification}','"real"'),
    jsonb_set(audit,'{0,result,period,from}','"2026-02-30"'),
    jsonb_set(audit,'{0,result,phone}','"fake"'),
    jsonb_set(audit,'{1,result}','{}'),
    jsonb_set(audit,'{0,name}','"unknown"'),
    jsonb_set(audit,'{2,result,rows,0,customer}','"Nombre real"'),
    jsonb_set(audit,'{2,result,limit}','2')
  ] loop
    begin
      perform public.assistant_finish_turn_tools(owner,cid,msg,'QA','completed',null,diagnostic,'[]',malformed);
      raise exception 'Auditoría inválida aceptada';
    exception when invalid_parameter_value then null; end;
  end loop;
  if not exists(select 1 from public.assistant_messages where id=msg and status='pending' and tool_invocations is null)
    or exists(select 1 from public.assistant_usage where message_id=msg) then raise exception 'Fallo dejó datos parciales'; end if;
  perform public.assistant_finish_turn_tools(owner,cid,msg,'QA','completed',null,diagnostic,'[]',audit);
  perform public.assistant_finish_turn_tools(owner,cid,msg,'QA','completed',null,diagnostic,'[]',audit);
  begin
    perform public.assistant_finish_turn_tools(owner,cid,msg,'QA','completed',null,diagnostic,'[]','[]');
    raise exception 'Se reemplazó auditoría';
  exception when serialization_failure then null; end;
  if not exists(select 1 from public.assistant_messages where id=msg and status='completed' and tool_invocations=audit)
    or (select count(*) from public.assistant_usage where message_id=msg)<>1 then raise exception 'Cierre o consumo inválido'; end if;
  reset role;
  set local role authenticated;
  if not exists(select 1 from public.assistant_messages where id=msg and tool_invocations=audit) then raise exception 'Propietario no recupera auditoría'; end if;
  perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),second,msg,2,'QA sin herramientas');
  reset role;
  set local role service_role;
  perform public.assistant_finish_turn_tools(owner,cid,second,'QA','completed',null,diagnostic,'[]','[]');
  if not exists(select 1 from public.assistant_messages where id=second and tool_invocations='[]'::jsonb) then raise exception 'No se guardó ausencia de herramientas'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',other_id,'role','authenticated')::text,true);
  set local role authenticated;
  if exists(select 1 from public.assistant_messages where id=msg) then raise exception 'Otro usuario puede consultar auditoría'; end if;
  reset role;
  if has_function_privilege('anon','public.assistant_finish_turn_tools(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb)','execute')
    or has_function_privilege('authenticated','public.assistant_finish_turn_tools(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb)','execute')
    or has_column_privilege('authenticated','public.assistant_messages','tool_invocations','UPDATE')
    or has_column_privilege('authenticated','public.assistant_messages','tool_invocations','INSERT') then
    raise exception 'Permisos excesivos';
  end if;
end $$;
select 'assistant_tool_invocations: OK' as result;
rollback;

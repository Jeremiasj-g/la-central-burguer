-- Evidencia de herramientas de prueba, vinculada al turno e inmutable.
-- NULL: histórico sin auditoría; []: turno auditado sin ejecución.
alter table public.assistant_messages add column tool_invocations jsonb;
alter table public.assistant_messages add constraint assistant_tool_snapshot_check
  check (tool_invocations is null or (
    role='assistant' and status in ('completed','error','interrupted')
    and jsonb_typeof(tool_invocations)='array'
    and octet_length(tool_invocations::text)<=16384
  ));

-- Validar forma y datos sintéticos antes del cierre transaccional.
create function public.assistant_finish_turn_tools(
  p_owner_id uuid,p_conversation_id uuid,p_assistant_message_id uuid,p_answer text,
  p_status text,p_error text,p_diagnostics jsonb,p_sources jsonb,p_tool_invocations jsonb
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
  owner_found uuid;
  tail public.assistant_messages%rowtype;
  entry jsonb;
  result_data jsonb;
  row_data jsonb;
  date_from date;
  date_to date;
begin
  if current_user <> 'service_role' then
    raise exception 'Operación exclusiva del servidor.' using errcode='42501';
  end if;
  if jsonb_typeof(p_tool_invocations) is distinct from 'array' then
    raise exception 'Auditoría inválida.' using errcode='22023';
  end if;
  if jsonb_array_length(p_tool_invocations)>3 or octet_length(p_tool_invocations::text)>16384 then
    raise exception 'Auditoría fuera de límite.' using errcode='22023';
  end if;
  for entry in select value from jsonb_array_elements(p_tool_invocations) loop
    if jsonb_typeof(entry) is distinct from 'object'
      or not (entry ?& array['name','outcome','durationMs','result'])
      or entry-array['name','outcome','durationMs','result'] <> '{}'::jsonb
      or coalesce(entry->>'name','') not in ('getSalesSummary','getTopCustomers')
      or coalesce(entry->>'outcome','') not in ('completed','denied','invalid_input','interrupted','error')
      or (entry->'durationMs'='null'::jsonb and entry->>'outcome'<>'interrupted')
      or (entry->'durationMs'<>'null'::jsonb and
        (jsonb_typeof(entry->'durationMs') is distinct from 'number' or coalesce(entry->>'durationMs','') !~ '^[0-9]{1,8}$'))
    then raise exception 'Invocación inválida.' using errcode='22023'; end if;
    if entry->>'outcome'<>'completed' then
      if entry->'result' is distinct from 'null'::jsonb then
        raise exception 'Una ejecución fallida no tiene resultado.' using errcode='22023';
      end if;
      continue;
    end if;
    result_data:=entry->'result';
    if jsonb_typeof(result_data) is distinct from 'object'
      or result_data->'source' is distinct from '"synthetic-business-v1"'::jsonb
      or result_data->'classification' is distinct from '"synthetic"'::jsonb
      or result_data->'currency' is distinct from '"ARS"'::jsonb
      or result_data->'criteria' is distinct from '"Solo pedidos ficticios completados; fechas inclusivas."'::jsonb
      or jsonb_typeof(result_data->'period') is distinct from 'object'
      or not ((result_data->'period') ?& array['from','to'])
      or (result_data->'period')-array['from','to'] <> '{}'::jsonb
      or coalesce(result_data#>>'{period,from}','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(result_data#>>'{period,to}','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    then raise exception 'Resultado sintético inválido.' using errcode='22023'; end if;
    begin
      date_from:=(result_data#>>'{period,from}')::date;
      date_to:=(result_data#>>'{period,to}')::date;
    exception when datetime_field_overflow or invalid_datetime_format then
      raise exception 'Fecha inválida.' using errcode='22023';
    end;
    if date_to-date_from not between 0 and 365 then
      raise exception 'Período inválido.' using errcode='22023';
    end if;
    if entry->>'name'='getSalesSummary' then
      if result_data-array['source','classification','currency','criteria','period','orderCount','customerCount','totalAmountArs'] <> '{}'::jsonb
        or jsonb_typeof(result_data->'orderCount') is distinct from 'number'
        or coalesce(result_data->>'orderCount','') !~ '^[0-9]{1,6}$'
        or jsonb_typeof(result_data->'customerCount') is distinct from 'number'
        or coalesce(result_data->>'customerCount','') !~ '^[0-9]{1,6}$'
        or jsonb_typeof(result_data->'totalAmountArs') is distinct from 'number'
        or coalesce(result_data->>'totalAmountArs','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$'
      then raise exception 'Resumen inválido.' using errcode='22023'; end if;
    else
      if result_data-array['source','classification','currency','criteria','period','metric','limit','matchingCustomers','rows'] <> '{}'::jsonb
        or coalesce(result_data->>'metric','') not in ('amount','orders')
        or jsonb_typeof(result_data->'limit') is distinct from 'number'
        or coalesce(result_data->>'limit','') !~ '^([1-9]|1[0-9]|20)$'
        or jsonb_typeof(result_data->'matchingCustomers') is distinct from 'number'
        or coalesce(result_data->>'matchingCustomers','') !~ '^[0-9]{1,6}$'
        or jsonb_typeof(result_data->'rows') is distinct from 'array'
      then raise exception 'Ranking inválido.' using errcode='22023'; end if;
      if jsonb_array_length(result_data->'rows') <> least((result_data->>'limit')::integer,(result_data->>'matchingCustomers')::integer) then
        raise exception 'Cantidad de filas inválida.' using errcode='22023';
      end if;
      for row_data in select value from jsonb_array_elements(result_data->'rows') loop
        if jsonb_typeof(row_data) is distinct from 'object'
          or row_data-array['customer','amountArs','orderCount'] <> '{}'::jsonb
          or coalesce(row_data->>'customer','') !~ '^Cliente ficticio (0[1-9]|1[0-2])$'
          or jsonb_typeof(row_data->'amountArs') is distinct from 'number'
          or coalesce(row_data->>'amountArs','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$'
          or jsonb_typeof(row_data->'orderCount') is distinct from 'number'
          or coalesce(row_data->>'orderCount','') !~ '^[1-9][0-9]{0,5}$'
        then raise exception 'Fila sintética inválida.' using errcode='22023'; end if;
      end loop;
      if (select count(distinct value->>'customer') from jsonb_array_elements(result_data->'rows'))<>jsonb_array_length(result_data->'rows') then
        raise exception 'Clientes duplicados.' using errcode='22023';
      end if;
    end if;
  end loop;

  select owner_id into owner_found from public.assistant_conversations where id=p_conversation_id for update;
  if not found or owner_found is distinct from p_owner_id then
    raise exception 'Conversación no disponible.' using errcode='42501';
  end if;
  select * into tail from public.assistant_messages where conversation_id=p_conversation_id order by position desc limit 1;
  if tail.id is distinct from p_assistant_message_id or tail.role is distinct from 'assistant' then
    raise exception 'La conversación cambió.' using errcode='40001';
  end if;
  if tail.status<>'pending' and tail.tool_invocations is distinct from p_tool_invocations then
    raise exception 'La auditoría ya está confirmada.' using errcode='40001';
  end if;
  perform public.assistant_finish_turn_knowledge(p_owner_id,p_conversation_id,p_assistant_message_id,
    p_answer,p_status,p_error,p_diagnostics,p_sources);
  if tail.status='pending' then
    update public.assistant_messages set tool_invocations=p_tool_invocations where id=tail.id;
  end if;
  return true;
end;
$$;
revoke all on function public.assistant_finish_turn_tools(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.assistant_finish_turn_tools(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb) to service_role;

create function private.assistant_tool_snapshot_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if old.tool_invocations is not null and new.tool_invocations is distinct from old.tool_invocations then
    raise exception 'La auditoría ya está confirmada.' using errcode='40001';
  end if;
  return new;
end;
$$;
revoke all on function private.assistant_tool_snapshot_guard() from public,anon,authenticated;
create trigger assistant_tool_snapshot_guard before update on public.assistant_messages
for each row execute function private.assistant_tool_snapshot_guard();

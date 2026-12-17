-- Búsqueda literal y paginación por cursor del historial privado.
create function public.assistant_list_history(
  p_owner_id uuid,
  p_query text default '',
  p_after_pinned boolean default null,
  p_after_updated_at timestamptz default null,
  p_after_id uuid default null,
  p_archived boolean default false
)
returns table (id uuid, title text, updated_at timestamptz, pinned boolean, archived_at timestamptz)
language plpgsql stable security invoker set search_path = ''
as $$
declare
  search_text text := translate(lower(normalize(btrim(coalesce(p_query, '')), NFD)),
    U&'\0300\0301\0302\0303\0308\0327', '');
begin
  if p_archived is null or char_length(coalesce(p_query, '')) > 160
    or num_nonnulls(p_after_pinned, p_after_updated_at, p_after_id) not in (0, 3) then
    raise exception 'Filtros de historial inválidos.' using errcode = '22023';
  end if;

  return query
    select c.id, c.title, c.updated_at, c.pinned, c.archived_at
    from public.assistant_conversations c
    where c.owner_id = p_owner_id
      and p_owner_id = (select auth.uid())
      and (c.archived_at is not null) = p_archived
      and (search_text = '' or strpos(
        translate(lower(normalize(c.title, NFD)), U&'\0300\0301\0302\0303\0308\0327', ''),
        search_text) > 0)
      and (p_after_id is null or (c.pinned, c.updated_at, c.id) <
        (p_after_pinned, p_after_updated_at, p_after_id))
    order by c.pinned desc, c.updated_at desc, c.id desc
    limit 51;
end;
$$;

revoke execute on function public.assistant_list_history(uuid,text,boolean,timestamptz,uuid,boolean)
  from public, anon, authenticated;
grant execute on function public.assistant_list_history(uuid,text,boolean,timestamptz,uuid,boolean)
  to authenticated;

-- Operaciones explícitas e idempotentes de historial, con RLS y bloqueo de fila.
create function public.assistant_manage_conversation(
  p_owner_id uuid, p_conversation_id uuid, p_action text, p_title text default null
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  chat public.assistant_conversations%rowtype;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then
    raise exception 'Sesión inválida.' using errcode='42501';
  end if;
  if p_action is null or p_action not in ('pin','unpin','archive','restore','rename','delete')
    or (p_action='rename' and (p_title is null or char_length(btrim(p_title)) not between 1 and 160))
    or (p_action<>'rename' and p_title is not null)
  then raise exception 'Acción inválida.' using errcode='22023'; end if;
  select * into chat from public.assistant_conversations where id=p_conversation_id for update;
  if not found or chat.owner_id is distinct from p_owner_id then
    raise exception 'Conversación no disponible.' using errcode='42501';
  end if;
  if p_action in ('archive','delete') and exists (
    select 1 from public.assistant_messages where conversation_id=chat.id
      and status='pending' and created_at > now()-interval '90 seconds'
  ) then raise exception 'Respuesta pendiente.' using errcode='40001'; end if;
  if p_action='pin' and chat.archived_at is not null then
    raise exception 'Restaurá la conversación antes de fijarla.' using errcode='22023';
  end if;
  case p_action
    when 'pin' then update public.assistant_conversations set pinned=true where id=chat.id and not pinned;
    when 'unpin' then update public.assistant_conversations set pinned=false where id=chat.id and pinned;
    when 'archive' then update public.assistant_conversations set archived_at=now(), pinned=false where id=chat.id and archived_at is null;
    when 'restore' then update public.assistant_conversations set archived_at=null, pinned=false where id=chat.id and archived_at is not null;
    when 'rename' then update public.assistant_conversations set title=btrim(p_title) where id=chat.id and title<>btrim(p_title);
    when 'delete' then delete from public.assistant_conversations where id=chat.id;
  end case;
  return true;
end;
$$;
revoke all on function public.assistant_manage_conversation(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.assistant_manage_conversation(uuid,uuid,text,text) to authenticated;

-- Diagnóstico privado y acotado en el cierre del turno. RPC anterior compatible.
create or replace function public.assistant_finish_turn_diagnostic(
  p_owner_id uuid,p_conversation_id uuid,p_assistant_message_id uuid,p_answer text,p_status text,p_error text,p_diagnostics jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  conversation public.assistant_conversations%rowtype;
  tail public.assistant_messages%rowtype;
  final_parts jsonb;
  final_metadata jsonb;
  attempt jsonb;
begin
  if p_owner_id is null or (current_user <> 'service_role' and (auth.uid() is null or auth.uid() is distinct from p_owner_id)) then
    raise exception 'Sesión inválida.' using errcode='42501';
  end if;
  if p_answer is null or octet_length(p_answer)>240000 or p_status is null
    or p_status not in ('completed','interrupted','error')
    or (p_status='completed' and (btrim(p_answer)='' or p_error is not null))
    or (p_status<>'completed' and (p_error is null or char_length(btrim(p_error)) not between 1 and 500))
  then raise exception 'Turno inválido.' using errcode='22023'; end if;
  if p_diagnostics is null or jsonb_typeof(p_diagnostics)<>'object'
    or octet_length(p_diagnostics::text)>4096
    or p_diagnostics->>'version' is distinct from '1'
    or jsonb_typeof(p_diagnostics->'attempts') is distinct from 'array'
    or jsonb_array_length(p_diagnostics->'attempts') not between 1 and 2
    or p_diagnostics->>'model' is null or p_diagnostics->>'model' !~ '^gemini-[a-z0-9.-]{1,100}$'
    or p_diagnostics - array['version','model','contextTurns','durationMs','firstTextMs','terminalCode','attempts'] <> '{}'::jsonb
  then raise exception 'Diagnóstico inválido.' using errcode='22023'; end if;
  if not (p_diagnostics ?& array['version','model','contextTurns','durationMs','firstTextMs','terminalCode','attempts'])
    or jsonb_typeof(p_diagnostics->'contextTurns') is distinct from 'number'
    or p_diagnostics->>'contextTurns' !~ '^[0-6]$'
    or jsonb_typeof(p_diagnostics->'durationMs') is distinct from 'number'
    or p_diagnostics->>'durationMs' !~ '^[0-9]{1,8}$'
    or coalesce(p_diagnostics->>'firstTextMs','0') !~ '^[0-9]{1,8}$'
    or coalesce(p_diagnostics->>'terminalCode','none') !~ '^[a-z_]{1,40}$'
  then raise exception 'Campos de diagnóstico inválidos.' using errcode='22023'; end if;
  for attempt in select value from jsonb_array_elements(p_diagnostics->'attempts') loop
    if jsonb_typeof(attempt)<>'object'
      or not (attempt ?& array['durationMs','firstTextMs','finishReason','providerFinishReason','errorCode','httpStatus','providerStatus','networkCode','inputTokens','outputTokens'])
      or attempt - array['durationMs','firstTextMs','finishReason','providerFinishReason','errorCode','httpStatus','providerStatus','networkCode','inputTokens','outputTokens'] <> '{}'::jsonb
      or coalesce(attempt->>'durationMs','') !~ '^[0-9]{1,8}$'
      or coalesce(attempt->>'firstTextMs','0') !~ '^[0-9]{1,8}$'
      or coalesce(attempt->>'finishReason','none') !~ '^[a-z-]{1,32}$'
      or coalesce(attempt->>'providerFinishReason','NONE') !~ '^[A-Z_]{1,40}$'
      or coalesce(attempt->>'errorCode','none') !~ '^[a-z_]{1,40}$'
      or coalesce(attempt->>'httpStatus','100') !~ '^[1-5][0-9]{2}$'
      or coalesce(attempt->>'providerStatus','NONE') !~ '^[A-Z_]{1,40}$'
      or coalesce(attempt->>'networkCode','NONE') !~ '^[A-Z_]{1,40}$'
      or coalesce(attempt->>'inputTokens','0') !~ '^[0-9]{1,12}$'
      or coalesce(attempt->>'outputTokens','0') !~ '^[0-9]{1,12}$'
    then raise exception 'Intento de diagnóstico inválido.' using errcode='22023'; end if;
  end loop;
  select * into conversation from public.assistant_conversations where id=p_conversation_id for update;
  if not found or conversation.owner_id is distinct from p_owner_id then
    raise exception 'Conversación no disponible.' using errcode='42501';
  end if;
  select * into tail from public.assistant_messages where conversation_id=p_conversation_id order by position desc limit 1;
  if tail.id is distinct from p_assistant_message_id or tail.role is distinct from 'assistant' then
    raise exception 'La conversación cambió.' using errcode='40001';
  end if;
  final_parts:=jsonb_build_array(jsonb_build_object('type','text','text',p_answer));
  final_metadata:=jsonb_strip_nulls(jsonb_build_object('error',p_error)) || jsonb_build_object('diagnostics',p_diagnostics);
  if tail.status<>'pending' then
    if tail.status=p_status and tail.parts=final_parts and tail.metadata=final_metadata then return true; end if;
    raise exception 'El turno ya está finalizado.' using errcode='40001';
  end if;
  update public.assistant_messages set parts=final_parts,status=p_status,metadata=final_metadata where id=tail.id;
  return true;
end;
$$;
revoke all on function public.assistant_finish_turn_diagnostic(uuid,uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.assistant_finish_turn_diagnostic(uuid,uuid,uuid,text,text,text,jsonb) to authenticated,service_role;

-- Cierre y métrica en la misma transacción. No se acepta consumo desde el navegador.
create function public.assistant_finish_turn_usage(
  p_owner_id uuid,p_conversation_id uuid,p_assistant_message_id uuid,p_answer text,p_status text,p_error text,p_diagnostics jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  input_count integer;
  output_count integer;
  elapsed integer;
  model_name text;
  stored public.assistant_usage%rowtype;
begin
  if current_user <> 'service_role' then
    raise exception 'Operación exclusiva del servidor.' using errcode='42501';
  end if;
  -- Valida propietario, turno vigente y diagnóstico; cualquier fallo revierte todo.
  perform public.assistant_finish_turn_diagnostic(p_owner_id,p_conversation_id,p_assistant_message_id,
    p_answer,p_status,p_error,p_diagnostics);
  -- Un intento sin información del proveedor hace desconocido el total, no cero.
  select case when count(value->>'inputTokens')=count(*) then sum((value->>'inputTokens')::bigint)::integer end,
    case when count(value->>'outputTokens')=count(*) then sum((value->>'outputTokens')::bigint)::integer end
  into input_count,output_count from jsonb_array_elements(p_diagnostics->'attempts');
  elapsed := (p_diagnostics->>'durationMs')::integer;
  model_name := p_diagnostics->>'model';
  insert into public.assistant_usage(message_id,model,input_tokens,output_tokens,duration_ms,status)
  values(p_assistant_message_id,model_name,input_count,output_count,elapsed,p_status)
  on conflict(message_id) do nothing;
  select * into stored from public.assistant_usage where message_id=p_assistant_message_id;
  if (stored.model,stored.input_tokens,stored.output_tokens,stored.duration_ms,stored.status)
    is distinct from (model_name,input_count,output_count,elapsed,p_status) then
    raise exception 'La métrica ya fue registrada con otros valores.' using errcode='40001';
  end if;
  return true;
end;
$$;
revoke all on function public.assistant_finish_turn_usage(uuid,uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.assistant_finish_turn_usage(uuid,uuid,uuid,text,text,text,jsonb) to service_role;


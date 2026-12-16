-- Diagnóstico privado y acotado en el cierre del turno. RPC anterior compatible.
create function public.assistant_finish_turn_diagnostic(
  p_owner_id uuid,p_conversation_id uuid,p_assistant_message_id uuid,p_answer text,p_status text,p_error text,p_diagnostics jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  conversation public.assistant_conversations%rowtype;
  tail public.assistant_messages%rowtype;
  final_parts jsonb;
  final_metadata jsonb;
  attempt jsonb;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then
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
grant execute on function public.assistant_finish_turn_diagnostic(uuid,uuid,uuid,text,text,text,jsonb) to authenticated;

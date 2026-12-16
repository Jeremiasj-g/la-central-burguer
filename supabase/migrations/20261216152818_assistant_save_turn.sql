-- Fase 3.2: guardar pregunta y respuesta juntas, con RLS del usuario.
create function public.assistant_save_turn(
  p_owner_id uuid, p_conversation_id uuid, p_user_message_id uuid, p_assistant_message_id uuid,
  p_expected_tail uuid, p_position integer, p_question text, p_answer text,
  p_status text, p_error text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  conversation public.assistant_conversations%rowtype;
  tail public.assistant_messages%rowtype;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then
    raise exception 'Sesión inválida.' using errcode = '42501';
  end if;
  if p_conversation_id is null or p_user_message_id is null
     or p_assistant_message_id is null or p_user_message_id = p_assistant_message_id
     or p_position is null or p_position < 0 or p_position > 2147483645 or p_position % 2 <> 0
     or p_question is null or char_length(btrim(p_question)) not between 1 and 3000
     or p_answer is null or octet_length(p_answer) > 240000
     or p_status is null or p_status not in ('completed','interrupted','error')
     or (p_status = 'completed' and (btrim(p_answer) = '' or p_error is not null))
     or (p_status <> 'completed' and (p_error is null or char_length(btrim(p_error)) not between 1 and 500))
  then raise exception 'Turno inválido.' using errcode = '22023'; end if;

  -- Serializar las escrituras del mismo chat. RLS impide acceder a chats ajenos.
  select * into conversation from public.assistant_conversations
    where id = p_conversation_id for update;
  if not found then
    if p_expected_tail is not null or p_position <> 0 then
      raise exception 'La conversación ya no está disponible.' using errcode = '40001';
    end if;
    insert into public.assistant_conversations (id,title)
      values (p_conversation_id,left(btrim(p_question),55))
      returning * into conversation;
  end if;
  if conversation.archived_at is not null then
    raise exception 'La conversación está archivada.' using errcode = '40001';
  end if;

  select * into tail from public.assistant_messages
    where conversation_id = p_conversation_id order by position desc limit 1;

  -- Repetir un guardado cuya respuesta de red se perdió no duplica el turno.
  if tail.id = p_assistant_message_id then
    if tail.position = p_position + 1 and tail.role = 'assistant'
       and tail.parts = jsonb_build_array(jsonb_build_object('type','text','text',p_answer))
       and tail.status = p_status and tail.metadata = jsonb_strip_nulls(jsonb_build_object('error',p_error))
       and exists (select 1 from public.assistant_messages
         where id = p_user_message_id and conversation_id = p_conversation_id
         and position = p_position and role = 'user'
         and parts = jsonb_build_array(jsonb_build_object('type','text','text',btrim(p_question))))
    then return to_jsonb(conversation); end if;
    raise exception 'Identificador de turno reutilizado.' using errcode = '22023';
  end if;

  if tail.id is distinct from p_expected_tail
     or p_position > coalesce(tail.position + 1,0)
     or (p_expected_tail is not null and tail.role <> 'assistant')
  then raise exception 'La conversación cambió. Volvé a abrirla antes de continuar.' using errcode = '40001'; end if;

  -- La edición confirmada sustituye únicamente el sufijo del historial.
  delete from public.assistant_messages where conversation_id = p_conversation_id and position >= p_position;
  insert into public.assistant_messages(id,conversation_id,position,role,parts,status,metadata)
  values
    (p_user_message_id,p_conversation_id,p_position,'user',
     jsonb_build_array(jsonb_build_object('type','text','text',btrim(p_question))),'completed','{}'::jsonb),
    (p_assistant_message_id,p_conversation_id,p_position+1,'assistant',
     jsonb_build_array(jsonb_build_object('type','text','text',p_answer)),p_status,
     jsonb_strip_nulls(jsonb_build_object('error',p_error)));
  select * into strict conversation from public.assistant_conversations where id = p_conversation_id;
  return to_jsonb(conversation);
end;
$$;
revoke all on function public.assistant_save_turn(uuid,uuid,uuid,uuid,uuid,integer,text,text,text,text) from public,anon,authenticated;
grant execute on function public.assistant_save_turn(uuid,uuid,uuid,uuid,uuid,integer,text,text,text,text) to authenticated;

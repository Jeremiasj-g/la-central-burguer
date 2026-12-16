-- Fase 3: inicio y cierre atómicos; historial recuperado bajo RLS.
create function public.assistant_begin_turn(
  p_owner_id uuid, p_conversation_id uuid, p_user_message_id uuid, p_assistant_message_id uuid,
  p_expected_tail uuid, p_position integer, p_question text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  conversation public.assistant_conversations%rowtype;
  tail public.assistant_messages%rowtype;
  history jsonb;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then
    raise exception 'Sesión inválida.' using errcode = '42501';
  end if;
  if p_conversation_id is null or p_user_message_id is null or p_assistant_message_id is null
     or p_user_message_id = p_assistant_message_id or p_position is null
     or p_position < 0 or p_position > 1998 or p_position % 2 <> 0
     or p_question is null or char_length(btrim(p_question)) not between 1 and 3000
  then raise exception 'Turno inválido.' using errcode = '22023'; end if;
  select * into conversation from public.assistant_conversations where id = p_conversation_id for update;
  if not found then
    if p_expected_tail is not null or p_position <> 0 then
      raise exception 'Conversación no disponible.' using errcode = '40001';
    end if;
    insert into public.assistant_conversations(id,title) values(p_conversation_id,left(btrim(p_question),55))
      returning * into conversation;
  end if;
  if conversation.owner_id is distinct from p_owner_id or conversation.archived_at is not null then
    raise exception 'Conversación no disponible.' using errcode = '42501';
  end if;
  select * into tail from public.assistant_messages where conversation_id=p_conversation_id order by position desc limit 1;
  if tail.id is distinct from p_expected_tail or p_position > coalesce(tail.position+1,0)
    or (tail.id is not null and tail.role <> 'assistant') then
    raise exception 'La conversación cambió.' using errcode = '40001';
  end if;
  if tail.status='pending' and (tail.created_at > now()-interval '90 seconds' or p_position > tail.position-1) then
    raise exception 'Hay una respuesta pendiente. Volvé a abrirla o regenerala cuando termine.' using errcode = '40001';
  end if;
  -- Sólo pares completos anteriores al punto de edición, en orden cronológico.
  select coalesce(jsonb_agg(jsonb_build_object('question',q,'answer',a) order by pos),'[]'::jsonb)
  into history from (
    select u.position as pos,
      left((select string_agg(e.value->>'text','' order by e.ordinality) from jsonb_array_elements(u.parts) with ordinality e where e.value->>'type'='text'),3000) as q,
      left((select string_agg(e.value->>'text','' order by e.ordinality) from jsonb_array_elements(a.parts) with ordinality e where e.value->>'type'='text'),12000) as a
    from public.assistant_messages u join public.assistant_messages a
      on a.conversation_id=u.conversation_id and a.position=u.position+1
    where u.conversation_id=p_conversation_id and u.position<p_position
      and u.role='user' and u.status='completed' and a.role='assistant' and a.status='completed'
    order by u.position desc limit 6
  ) pairs where btrim(q)<>'' and btrim(a)<>'';
  delete from public.assistant_messages where conversation_id=p_conversation_id and position>=p_position;
  insert into public.assistant_messages(id,conversation_id,position,role,parts,status,metadata) values
    (p_user_message_id,p_conversation_id,p_position,'user',jsonb_build_array(jsonb_build_object('type','text','text',btrim(p_question))),'completed','{}'),
    (p_assistant_message_id,p_conversation_id,p_position+1,'assistant','[]','pending','{}');
  return history;
end;
$$;
create function public.assistant_finish_turn(
  p_owner_id uuid,p_conversation_id uuid,p_assistant_message_id uuid,p_answer text,p_status text,p_error text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  conversation public.assistant_conversations%rowtype;
  tail public.assistant_messages%rowtype;
  final_parts jsonb;
  final_metadata jsonb;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner_id then
    raise exception 'Sesión inválida.' using errcode='42501';
  end if;
  if p_answer is null or octet_length(p_answer)>240000 or p_status is null
    or p_status not in ('completed','interrupted','error')
    or (p_status='completed' and (btrim(p_answer)='' or p_error is not null))
    or (p_status<>'completed' and (p_error is null or char_length(btrim(p_error)) not between 1 and 500))
  then raise exception 'Turno inválido.' using errcode='22023'; end if;
  select * into conversation from public.assistant_conversations where id=p_conversation_id for update;
  if not found or conversation.owner_id is distinct from p_owner_id then
    raise exception 'Conversación no disponible.' using errcode='42501';
  end if;
  select * into tail from public.assistant_messages where conversation_id=p_conversation_id order by position desc limit 1;
  if tail.id is distinct from p_assistant_message_id or tail.role is distinct from 'assistant' then
    raise exception 'La conversación cambió.' using errcode='40001';
  end if;
  final_parts:=jsonb_build_array(jsonb_build_object('type','text','text',p_answer));
  final_metadata:=jsonb_strip_nulls(jsonb_build_object('error',p_error));
  if tail.status<>'pending' then
    if tail.status=p_status and tail.parts=final_parts and tail.metadata=final_metadata then return true; end if;
    raise exception 'El turno ya está finalizado.' using errcode='40001';
  end if;
  update public.assistant_messages set parts=final_parts,status=p_status,metadata=final_metadata where id=tail.id;
  return true;
end;
$$;
revoke all on function public.assistant_begin_turn(uuid,uuid,uuid,uuid,uuid,integer,text) from public,anon,authenticated;
revoke all on function public.assistant_finish_turn(uuid,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.assistant_begin_turn(uuid,uuid,uuid,uuid,uuid,integer,text) to authenticated;
grant execute on function public.assistant_finish_turn(uuid,uuid,uuid,text,text,text) to authenticated;
-- Evitar que clientes antiguos sustituyan un turno en curso por su copia local.
revoke execute on function public.assistant_save_turn(uuid,uuid,uuid,uuid,uuid,integer,text,text,text,text) from authenticated;

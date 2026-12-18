-- A chat that has contained real data is permanently isolated from provider context.
alter table public.assistant_conversations add column private_only boolean not null default false;
grant update (private_only) on public.assistant_conversations to authenticated;
create function private.assistant_private_chat_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if old.private_only and not new.private_only then
    raise exception 'El chat privado no se puede volver externo.' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function private.assistant_private_chat_guard() from public,anon,authenticated;
create trigger assistant_private_chat_guard before update on public.assistant_conversations
for each row execute function private.assistant_private_chat_guard();

create function public.assistant_begin_turn_routed(
  p_owner_id uuid, p_conversation_id uuid, p_user_message_id uuid, p_assistant_message_id uuid,
  p_expected_tail uuid, p_position integer, p_question text, p_private boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  conversation public.assistant_conversations%rowtype;
  tail public.assistant_messages%rowtype;
  history jsonb;
begin
  if p_private is null or auth.uid() is null or auth.uid() is distinct from p_owner_id then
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
  if conversation.private_only and not p_private then
    raise exception 'Este chat es privado.' using errcode='42501';
  end if;
  if p_private and not conversation.private_only then
    update public.assistant_conversations set private_only=true where id=p_conversation_id;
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
  if p_private then history:='[]'::jsonb; else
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
  end if;
  delete from public.assistant_messages where conversation_id=p_conversation_id and position>=p_position;
  insert into public.assistant_messages(id,conversation_id,position,role,parts,status,metadata) values
    (p_user_message_id,p_conversation_id,p_position,'user',jsonb_build_array(jsonb_build_object('type','text','text',btrim(p_question))),'completed','{}'),
    (p_assistant_message_id,p_conversation_id,p_position+1,'assistant','[]','pending','{}');
  return history;
end;
$$;

revoke all on function public.assistant_begin_turn_routed(uuid,uuid,uuid,uuid,uuid,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.assistant_begin_turn_routed(uuid,uuid,uuid,uuid,uuid,integer,text,boolean) to authenticated;
-- Existing callers cannot bypass the private-only guard.
create or replace function public.assistant_begin_turn(
 p_owner_id uuid,p_conversation_id uuid,p_user_message_id uuid,p_assistant_message_id uuid,p_expected_tail uuid,p_position integer,p_question text
) returns jsonb language sql security invoker set search_path='' as $$
 select public.assistant_begin_turn_routed(p_owner_id,p_conversation_id,p_user_message_id,p_assistant_message_id,p_expected_tail,p_position,p_question,false);
$$;

create function public.assistant_finish_private_turn(
 p_owner_id uuid,p_conversation_id uuid,p_assistant_message_id uuid,p_answer text,p_status text,p_error text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
 conversation public.assistant_conversations%rowtype;
 tail public.assistant_messages%rowtype;
 final_parts jsonb;
 final_metadata jsonb;
begin
 if current_user<>'service_role' then raise exception 'Operación exclusiva del servidor.' using errcode='42501'; end if;
 if p_answer is null or octet_length(p_answer)>240000 or p_status is null
   or p_status not in ('completed','interrupted','error')
   or (p_status='completed' and (btrim(p_answer)='' or p_error is not null))
   or (p_status<>'completed' and (p_error is null or char_length(btrim(p_error)) not between 1 and 500))
 then raise exception 'Turno inválido.' using errcode='22023'; end if;
 select * into conversation from public.assistant_conversations where id=p_conversation_id for update;
 if not found or conversation.owner_id is distinct from p_owner_id or not conversation.private_only then
   raise exception 'Conversación no disponible.' using errcode='42501';
 end if;
 select * into tail from public.assistant_messages where conversation_id=p_conversation_id order by position desc limit 1;
 if tail.id is distinct from p_assistant_message_id or tail.role is distinct from 'assistant' then
   raise exception 'La conversación cambió.' using errcode='40001';
 end if;
 final_parts:=jsonb_build_array(jsonb_build_object('type','text','text',p_answer));
 final_metadata:=jsonb_strip_nulls(jsonb_build_object('error',p_error,'origin','private'));
 if tail.status<>'pending' then
   if tail.status=p_status and tail.parts=final_parts and tail.metadata=final_metadata and tail.knowledge_sources='[]'::jsonb then return true; end if;
   raise exception 'Turno ya confirmado.' using errcode='40001';
 end if;
 update public.assistant_messages set parts=final_parts,status=p_status,metadata=final_metadata,knowledge_sources='[]'::jsonb
 where id=tail.id;
 return true;
end $$;
revoke all on function public.assistant_finish_private_turn(uuid,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.assistant_finish_private_turn(uuid,uuid,uuid,text,text,text) to service_role;

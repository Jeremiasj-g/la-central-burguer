-- Persist fictional agent evidence and knowledge; never finalize private conversations.
create function public.assistant_finish_synthetic_agent_turn(
 p_owner_id uuid,p_conversation_id uuid,p_assistant_message_id uuid,p_answer text,
 p_status text,p_error text,p_diagnostics jsonb,p_sources jsonb,p_tool_invocations jsonb
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
 conversation public.assistant_conversations%rowtype;
 tail public.assistant_messages%rowtype;
 entry jsonb;
begin
 if current_user <> 'service_role' then
   raise exception 'Operación exclusiva del servidor.' using errcode='42501';
 end if;
 if jsonb_typeof(p_tool_invocations) is distinct from 'array' then
   raise exception 'Auditoría inválida.' using errcode='22023';
 end if;
 if jsonb_array_length(p_tool_invocations) not between 1 and 7
   or octet_length(p_tool_invocations::text)>16384
   or p_tool_invocations->0 is distinct from '{"classification":"synthetic-agent-v2"}'::jsonb then
   raise exception 'Auditoría inválida.' using errcode='22023';
 end if;
 for entry in select value from jsonb_array_elements(p_tool_invocations) with ordinality as item(value,num) where num>1 loop
   if jsonb_typeof(entry) is distinct from 'object'
     or not (entry ?& array['name','detail','durationMs','outcome'])
     or entry-array['name','detail','durationMs','outcome'] <> '{}'::jsonb
     or coalesce(entry->>'name','') not in ('Ingredientes','Productos','Recetas','Ventas','Clientes','Ventas por producto/categoría')
     or jsonb_typeof(entry->'detail') is distinct from 'string'
     or char_length(entry->>'detail') not between 1 and 200
     or jsonb_typeof(entry->'durationMs') is distinct from 'number'
     or coalesce(entry->>'durationMs','') !~ '^[0-9]{1,8}$'
     or coalesce(entry->>'outcome','') not in ('completed','error','interrupted')
   then raise exception 'Invocación inválida.' using errcode='22023'; end if;
 end loop;
 select * into conversation from public.assistant_conversations where id=p_conversation_id for update;
 if not found or conversation.owner_id is distinct from p_owner_id or conversation.private_only then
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
revoke all on function public.assistant_finish_synthetic_agent_turn(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.assistant_finish_synthetic_agent_turn(uuid,uuid,uuid,text,text,text,jsonb,jsonb,jsonb) to service_role;

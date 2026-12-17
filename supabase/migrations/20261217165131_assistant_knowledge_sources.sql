-- Instantánea histórica de evidencia sintética, no un catálogo de documentos.
-- NULL distingue mensajes anteriores/no procesados; [] indica ausencia de fuentes.
alter table public.assistant_messages add column knowledge_sources jsonb;
alter table public.assistant_messages add constraint assistant_knowledge_snapshot_check
  check (knowledge_sources is null or (
    role='assistant' and status in ('completed','error','interrupted')
    and jsonb_typeof(knowledge_sources)='array' and octet_length(knowledge_sources::text)<=8192
  ));

-- Mantiene el cierre y consumo existentes; la instantánea se confirma en la misma transacción.
create function public.assistant_finish_turn_knowledge(
  p_owner_id uuid,p_conversation_id uuid,p_assistant_message_id uuid,p_answer text,
  p_status text,p_error text,p_diagnostics jsonb,p_sources jsonb
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
  owner_id_found uuid;
  tail public.assistant_messages%rowtype;
  source jsonb;
begin
  if current_user <> 'service_role' then
    raise exception 'Operación exclusiva del servidor.' using errcode='42501';
  end if;
  if p_sources is null or jsonb_typeof(p_sources) is distinct from 'array' then
    raise exception 'Fuentes inválidas.' using errcode='22023';
  end if;
  if jsonb_array_length(p_sources)>3 or octet_length(p_sources::text)>8192
     or (p_status is distinct from 'completed' and p_sources<>'[]'::jsonb) then
    raise exception 'Fuentes inválidas.' using errcode='22023';
  end if;
  for source in select value from jsonb_array_elements(p_sources) loop
    if jsonb_typeof(source) is distinct from 'object'
      or not (source ?& array['id','title','version','classification','source','content'])
      or source-array['id','title','version','classification','source','content'] <> '{}'::jsonb
      or jsonb_typeof(source->'id') is distinct from 'string'
      or coalesce(source->>'id','') !~ '^demo-[a-z]+-[0-9]{2}$'
      or jsonb_typeof(source->'version') is distinct from 'number'
      or coalesce(source->>'version','') !~ '^[1-9][0-9]{0,5}$'
      or (source->>'version')::integer>100000
      or source->'classification' is distinct from '"synthetic"'::jsonb
      or jsonb_typeof(source->'title') is distinct from 'string'
      or char_length(btrim(source->>'title')) not between 1 and 160
      or jsonb_typeof(source->'source') is distinct from 'string'
      or char_length(btrim(source->>'source')) not between 1 and 160
      or jsonb_typeof(source->'content') is distinct from 'string'
      or char_length(btrim(source->>'content')) not between 1 and 600
    then raise exception 'Fragmento inválido.' using errcode='22023'; end if;
  end loop;
  if (select count(distinct value->>'id') from jsonb_array_elements(p_sources))<>jsonb_array_length(p_sources) then
    raise exception 'Fuentes duplicadas.' using errcode='22023';
  end if;

  select owner_id into owner_id_found from public.assistant_conversations
    where id=p_conversation_id for update;
  if not found or owner_id_found is distinct from p_owner_id then
    raise exception 'Conversación no disponible.' using errcode='42501';
  end if;
  select * into tail from public.assistant_messages where conversation_id=p_conversation_id order by position desc limit 1;
  if tail.id is distinct from p_assistant_message_id or tail.role is distinct from 'assistant' then
    raise exception 'La conversación cambió.' using errcode='40001';
  end if;
  if tail.status<>'pending' and tail.knowledge_sources is distinct from p_sources then
    raise exception 'El turno ya tiene otras fuentes o pertenece a una versión anterior.' using errcode='40001';
  end if;
  perform public.assistant_finish_turn_usage(p_owner_id,p_conversation_id,p_assistant_message_id,
    p_answer,p_status,p_error,p_diagnostics);
  if tail.status='pending' then
    update public.assistant_messages set knowledge_sources=p_sources where id=tail.id;
  end if;
  return true;
end;
$$;
revoke all on function public.assistant_finish_turn_knowledge(uuid,uuid,uuid,text,text,text,jsonb,jsonb)
  from public,anon,authenticated;
grant execute on function public.assistant_finish_turn_knowledge(uuid,uuid,uuid,text,text,text,jsonb,jsonb) to service_role;
-- No se concede INSERT/UPDATE sobre la nueva columna al navegador.

-- Los grants previos permiten editar partes de mensajes propios. No permitir
-- que una respuesta con evidencia confirmada conserve sus referencias al cambiar su texto.
create function private.assistant_knowledge_snapshot_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if old.knowledge_sources is not null and (
    new.parts is distinct from old.parts or new.status is distinct from old.status
    or new.knowledge_sources is distinct from old.knowledge_sources
    or new.metadata is distinct from old.metadata
  ) then
    raise exception 'La respuesta con evidencia ya está confirmada; regenerá el turno.' using errcode='40001';
  end if;
  return new;
end;
$$;
revoke all on function private.assistant_knowledge_snapshot_guard() from public,anon,authenticated;
create trigger assistant_knowledge_snapshot_guard before update on public.assistant_messages
for each row execute function private.assistant_knowledge_snapshot_guard();

-- Central Assistant / fase 3. Solo historial privado; sin datos de negocio.
create table public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  model text check (model is null or char_length(btrim(model)) between 1 and 120),
  pinned boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index assistant_conversations_history_idx
  on public.assistant_conversations (owner_id, pinned desc, updated_at desc, id desc)
  where archived_at is null;
create index assistant_conversations_archive_idx
  on public.assistant_conversations (owner_id, updated_at desc, id desc)
  where archived_at is not null;

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.assistant_conversations(id) on delete cascade,
  position integer not null check (position >= 0),
  role text not null check (role in ('user', 'assistant')),
  parts jsonb not null check (
    jsonb_typeof(parts) = 'array' and octet_length(parts::text) <= 262144
  ),
  status text not null default 'completed' check (status in ('pending', 'completed', 'interrupted', 'error')),
  metadata jsonb not null default '{}'::jsonb check (
    jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 16384
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conversation_id, position),
  check (role = 'assistant' or status = 'completed'),
  check (status <> 'completed' or jsonb_array_length(parts) > 0)
);

-- Métricas de proveedor, no editables desde el navegador.
create table public.assistant_usage (
  message_id uuid primary key references public.assistant_messages(id) on delete cascade,
  model text not null check (char_length(btrim(model)) between 1 and 120),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  duration_ms integer not null check (duration_ms >= 0),
  status text not null check (status in ('completed', 'interrupted', 'error')),
  created_at timestamptz not null default now()
);

alter table public.assistant_conversations enable row level security;
alter table public.assistant_messages enable row level security;
alter table public.assistant_usage enable row level security;

revoke all on public.assistant_conversations, public.assistant_messages, public.assistant_usage
  from public, anon, authenticated;
grant select, delete on public.assistant_conversations, public.assistant_messages to authenticated;
grant insert (id, title, model, pinned, archived_at) on public.assistant_conversations to authenticated;
grant update (title, model, pinned, archived_at, updated_at) on public.assistant_conversations to authenticated;
grant insert (id, conversation_id, position, role, parts, status, metadata) on public.assistant_messages to authenticated;
grant update (parts, status, metadata) on public.assistant_messages to authenticated;
grant select on public.assistant_usage to authenticated;
grant select, insert, update, delete on public.assistant_usage to service_role;

create policy assistant_conversations_owner on public.assistant_conversations
  for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_admin()))
  with check (owner_id = (select auth.uid()) and (select private.is_admin()));

-- RLS de la conversación también se aplica a las subconsultas.
create policy assistant_messages_owner on public.assistant_messages
  for all to authenticated
  using (conversation_id in (select id from public.assistant_conversations))
  with check (conversation_id in (select id from public.assistant_conversations));

create policy assistant_usage_owner_read on public.assistant_usage
  for select to authenticated
  using (message_id in (select id from public.assistant_messages));

create function private.assistant_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger assistant_conversations_updated_at
before update on public.assistant_conversations
for each row execute function private.assistant_set_updated_at();

create trigger assistant_messages_updated_at
before update on public.assistant_messages
for each row execute function private.assistant_set_updated_at();

create function private.assistant_touch_conversation()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.assistant_conversations
    set updated_at = now()
    where id = case when tg_op = 'DELETE' then old.conversation_id else new.conversation_id end;
  return null;
end;
$$;

create trigger assistant_messages_touch_conversation
after insert or update or delete on public.assistant_messages
for each row execute function private.assistant_touch_conversation();

create function private.assistant_validate_usage_message()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.assistant_messages
    where id = new.message_id and role = 'assistant'
  ) then
    raise exception 'Las métricas requieren un mensaje del asistente.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger assistant_usage_message_role
before insert or update of message_id on public.assistant_usage
for each row execute function private.assistant_validate_usage_message();

revoke execute on function private.assistant_set_updated_at(),
  private.assistant_touch_conversation(), private.assistant_validate_usage_message() from public, anon, authenticated;

comment on table public.assistant_conversations is 'Historial privado del administrador; eliminar una conversación elimina exclusivamente sus mensajes y métricas.';
comment on column public.assistant_messages.parts is 'Payload ordenado de partes del mensaje, compatible con futuras respuestas estructuradas.';
comment on table public.assistant_usage is 'Métricas informativas del proveedor por respuesta; no representa facturación ni auditoría financiera.';

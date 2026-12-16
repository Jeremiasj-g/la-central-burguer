-- Ejecutar únicamente en desarrollo, como postgres. No deja datos de prueba.
begin;
do $$
declare
  admin_id uuid;
  other_id uuid;
  own_chat uuid := gen_random_uuid();
  other_chat uuid := gen_random_uuid();
  own_message uuid := gen_random_uuid();
  other_message uuid := gen_random_uuid();
  user_message uuid := gen_random_uuid();
  affected integer;
begin
  select p.id into admin_id
  from public.profiles p join auth.users u on u.id = p.id
  where p.active and p.archived_at is null and exists (
    select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
    where ur.user_id = p.id and r.code = 'admin' and r.active
  ) limit 1;
  select p.id into other_id
  from public.profiles p join auth.users u on u.id = p.id
  where p.active and p.archived_at is null and not exists (
    select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
    where ur.user_id = p.id and r.code = 'admin' and r.active
  ) limit 1;
  if admin_id is null or other_id is null then
    raise exception 'Se necesita un administrador y un usuario no administrador activos en desarrollo.';
  end if;

  insert into public.assistant_conversations (id, owner_id, title)
    values (other_chat, other_id, 'QA sintético ajeno');
  insert into public.assistant_messages (id, conversation_id, position, role, parts)
    values (other_message, other_chat, 0, 'assistant', '[{"type":"text","text":"QA"}]');
  insert into public.assistant_usage (message_id, model, duration_ms, status)
    values (other_message, 'qa-model', 1, 'completed');

  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.assistant_conversations (id, title) values (own_chat, 'QA sintético propio');
  insert into public.assistant_messages (id, conversation_id, position, role, parts)
    values (user_message, own_chat, 0, 'user', '[{"type":"text","text":"QA"}]');
  insert into public.assistant_messages (id, conversation_id, position, role, parts, status)
    values (own_message, own_chat, 1, 'assistant', '[]', 'pending');
  update public.assistant_messages set parts = '[{"type":"text","text":"QA"}]', status = 'completed'
    where id = own_message;
  update public.assistant_conversations set pinned = true, title = 'QA renombrado', archived_at = now()
    where id = own_chat;
  if not exists (select 1 from public.assistant_conversations where id = own_chat and pinned and archived_at is not null) then
    raise exception 'No se puede leer/modificar conversación propia';
  end if;

  if exists (select 1 from public.assistant_conversations where id = other_chat)
    or exists (select 1 from public.assistant_messages where id = other_message)
    or exists (select 1 from public.assistant_usage where message_id = other_message) then
    raise exception 'Fuga de historial ajeno';
  end if;
  update public.assistant_conversations set title = 'QA prohibido' where id = other_chat;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Modificación de historial ajeno'; end if;
  delete from public.assistant_messages where id = other_message;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Borrado de mensaje ajeno'; end if;
  begin
    insert into public.assistant_messages (conversation_id, position, role, parts)
      values (other_chat, 1, 'user', '[{"type":"text","text":"QA"}]');
    raise exception 'Inserción en conversación ajena permitida';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.assistant_messages (conversation_id, position, role, parts)
      values (own_chat, 0, 'user', '[{"type":"text","text":"QA"}]');
    raise exception 'Posición duplicada permitida';
  exception when unique_violation then null;
  end;
  begin
    update public.assistant_conversations set owner_id = other_id where id = own_chat;
    raise exception 'Cambio de dueño permitido';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.assistant_usage (message_id, model, duration_ms, status)
      values (own_message, 'qa-model', 1, 'completed');
    raise exception 'Métricas manipulables desde cliente';
  exception when insufficient_privilege then null;
  end;

  reset role;
  begin
    insert into public.assistant_usage (message_id, model, duration_ms, status)
      values (user_message, 'qa-model', 1, 'completed');
    raise exception 'Métricas asociadas a mensaje de usuario';
  exception when check_violation then null;
  end;
  insert into public.assistant_usage (message_id, model, duration_ms, status)
    values (own_message, 'qa-model', 1, 'completed');

  set local role authenticated;
  if not exists (select 1 from public.assistant_usage where message_id = own_message) then
    raise exception 'El dueño no puede leer sus métricas';
  end if;
  delete from public.assistant_conversations where id = own_chat;
  reset role;
  if exists (select 1 from public.assistant_messages where conversation_id = own_chat)
    or exists (select 1 from public.assistant_usage where message_id = own_message) then
    raise exception 'Eliminación incompleta de conversación';
  end if;

  perform set_config('request.jwt.claim.sub', other_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', other_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if exists (select 1 from public.assistant_conversations where id = other_chat) then
    raise exception 'Usuario no administrador puede consultar su conversación';
  end if;
  begin
    insert into public.assistant_conversations (title) values ('QA prohibido');
    raise exception 'Usuario no administrador puede crear conversaciones';
  exception when insufficient_privilege then null;
  end;
  reset role;
  set local role anon;
  begin
    perform 1 from public.assistant_conversations;
    raise exception 'Anónimo puede consultar conversaciones';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $$;
select 'assistant_persistence: OK' as result;
rollback;

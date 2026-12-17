-- Ejecutar sólo en desarrollo. Datos sintéticos y rollback.
begin;
do $$
declare
  admin_id uuid;
  other_id uuid;
  marker text := gen_random_uuid()::text;
  search_term text;
  last_seen record;
  page_ids uuid[];
  next_ids uuid[];
  pinned_id uuid := gen_random_uuid();
begin
  select p.id into admin_id from public.profiles p
    where p.active and p.archived_at is null and exists (
      select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
      where ur.user_id=p.id and r.code='admin' and r.active
    ) limit 1;
  select p.id into other_id from public.profiles p
    where p.active and p.archived_at is null and not exists (
      select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
      where ur.user_id=p.id and r.code='admin' and r.active
    ) limit 1;
  if admin_id is null or other_id is null then
    raise exception 'QA requiere un admin y un no admin activos';
  end if;
  search_term := marker || ' arbol %_';
  insert into public.assistant_conversations(owner_id,title)
    select admin_id, marker || ' ÁRBOL %_ ' || i from generate_series(1,52) i;
  insert into public.assistant_conversations(id,owner_id,title,pinned)
    values (pinned_id,admin_id,marker || ' Árbol %_ fijado',true);
  insert into public.assistant_conversations(owner_id,title,archived_at)
    values (admin_id,marker || ' Árbol %_ archivado',now());
  insert into public.assistant_conversations(owner_id,title)
    values (admin_id,marker || ' Árbol distinto'),
           (other_id,marker || ' Árbol %_ ajeno');

  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',admin_id,'role','authenticated')::text,true);
  set local role authenticated;

  if (select count(*) from public.assistant_list_conversations(admin_id,search_term))<>51 then
    raise exception 'La búsqueda no devuelve el límite esperado';
  end if;
  if (select id from public.assistant_list_conversations(admin_id,search_term) limit 1)<>pinned_id then
    raise exception 'Fijados no aparecen primero';
  end if;
  select array_agg(id) into page_ids from (
    select id from public.assistant_list_conversations(admin_id,search_term) limit 50
  ) page;
  select * into last_seen from public.assistant_list_conversations(admin_id,search_term) offset 49 limit 1;
  select array_agg(id) into next_ids from public.assistant_list_conversations(
    admin_id,search_term,last_seen.pinned,last_seen.updated_at,last_seen.id);
  if cardinality(next_ids) is distinct from 3 or page_ids && next_ids then
    raise exception 'Paginación duplicada o incompleta';
  end if;
  if exists(select 1 from public.assistant_list_conversations(other_id,search_term)) then
    raise exception 'Historial ajeno visible';
  end if;
  if exists(select 1 from public.assistant_list_conversations(admin_id,marker || ' sin coincidencias')) then
    raise exception 'Búsqueda sin resultados incorrecta';
  end if;
  begin
    perform 1 from public.assistant_list_conversations(admin_id,repeat('x',161));
    raise exception 'Consulta demasiado larga aceptada';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform 1 from public.assistant_list_conversations(admin_id,search_term,true);
    raise exception 'Cursor incompleto aceptado';
  exception when invalid_parameter_value then null;
  end;
  reset role;

  perform set_config('request.jwt.claim.sub',other_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',other_id,'role','authenticated')::text,true);
  set local role authenticated;
  if exists(select 1 from public.assistant_list_conversations(other_id,search_term)) then
    raise exception 'Usuario no administrador puede buscar';
  end if;
  reset role;
  set local role anon;
  begin
    perform 1 from public.assistant_list_conversations(admin_id,search_term);
    raise exception 'Anónimo puede ejecutar RPC';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $$;
select 'assistant_history: OK' as result;
rollback;

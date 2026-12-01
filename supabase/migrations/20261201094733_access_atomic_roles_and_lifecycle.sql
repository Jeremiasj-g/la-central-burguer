-- Serialize access management writes; service-role-only RPCs called after Edge JWT verification.
-- Auth API changes remain outside PostgreSQL transactions; never use these RPCs from browsers.
create or replace function private.assert_access_management_actor(actor_uuid uuid)
returns void language plpgsql stable set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles p join public.user_roles ur on ur.user_id=p.id
    join public.roles r on r.id=ur.role_id join auth.users u on u.id=p.id
    where p.id=actor_uuid and p.active and p.archived_at is null and r.code='admin' and r.active
      and (u.invited_at is null or u.email_confirmed_at is not null)
  ) then raise exception 'No autorizado.' using errcode='42501'; end if;
end;
$$;
revoke all on function private.assert_access_management_actor(uuid) from public, anon, authenticated;

create or replace function private.assert_access_admin_survives(target_uuid uuid)
returns void language plpgsql stable set search_path = '' as $$
begin
  if exists (
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
    join public.profiles p on p.id=ur.user_id join auth.users u on u.id=p.id
    where ur.user_id=target_uuid and r.code='admin' and r.active and p.active and p.archived_at is null
      and (u.invited_at is null or u.email_confirmed_at is not null)
  ) and not exists (
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
    join public.profiles p on p.id=ur.user_id join auth.users u on u.id=p.id
    where ur.user_id<>target_uuid and r.code='admin' and r.active and p.active and p.archived_at is null
      and (u.invited_at is null or u.email_confirmed_at is not null)
  ) then raise exception 'No podés quitar o desactivar al último administrador activo.' using errcode='22023'; end if;
end;
$$;
revoke all on function private.assert_access_admin_survives(uuid) from public, anon, authenticated;

create or replace function public.access_replace_user_roles(actor_uuid uuid, target_uuid uuid, role_uuids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare requested integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(728431,1);
  perform private.assert_access_management_actor(actor_uuid);
  perform 1 from public.profiles where id=target_uuid for update;
  if not found then raise exception 'Usuario no encontrado.' using errcode='22023'; end if;
  if coalesce(cardinality(role_uuids),0)=0 or array_position(role_uuids,null) is not null then raise exception 'Seleccioná al menos un rol válido.' using errcode='22023'; end if;
  select count(distinct x) into requested from unnest(role_uuids) x;
  perform 1 from public.roles where id=any(role_uuids) for share;
  if (select count(*) from public.roles where id=any(role_uuids) and active)<>requested then raise exception 'Uno o más roles no existen o están inactivos.' using errcode='22023'; end if;
  if not exists(select 1 from public.roles where id=any(role_uuids) and code='admin' and active) then
    perform private.assert_access_admin_survives(target_uuid);
  end if;
  if not exists(select 1 from public.roles where id=any(role_uuids) and code='delivery' and active)
    and exists(select 1 from public.delivery_assignments a join public.delivery_driver_rates r on r.id=a.rate_id where r.driver_id=target_uuid and a.status::text in ('assigned','accepted','picked_up','in_transit'))
  then raise exception 'El repartidor tiene entregas activas.' using errcode='22023'; end if;
  insert into public.user_roles(user_id,role_id,assigned_by)
    select target_uuid,x,actor_uuid from (select distinct unnest(role_uuids) x) t on conflict(user_id,role_id) do nothing;
  delete from public.user_roles where user_id=target_uuid and not(role_id=any(role_uuids));
end;
$$;
revoke all on function public.access_replace_user_roles(uuid,uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.access_replace_user_roles(uuid,uuid,uuid[]) to service_role;

create or replace function public.access_update_user_lifecycle(actor_uuid uuid, target_uuid uuid, operation text, desired_active boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare target public.profiles%rowtype; next_active boolean; next_archived timestamptz; pending boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(728431,1);
  perform private.assert_access_management_actor(actor_uuid);
  select * into target from public.profiles where id=target_uuid for update;
  if not found then raise exception 'Usuario no encontrado.' using errcode='22023'; end if;
  select (u.invited_at is not null and u.email_confirmed_at is null) into pending from auth.users u where u.id=target_uuid;
  next_archived:=target.archived_at;
  if operation='setActive' then
    if desired_active is null or target.archived_at is not null then raise exception 'El usuario no está disponible para cambiar su estado.' using errcode='22023'; end if;
    if desired_active and pending then raise exception 'La invitación todavía está pendiente de activación.' using errcode='22023'; end if;
    next_active:=desired_active;
  elsif operation='archive' then
    if target_uuid=actor_uuid then raise exception 'No podés archivar tu propia cuenta.' using errcode='22023'; end if;
    next_active:=false; next_archived:=coalesce(target.archived_at,now());
  elsif operation='restore' then
    if target.archived_at is null then raise exception 'El usuario no está archivado.' using errcode='22023'; end if;
    next_active:=not coalesce(pending,false); next_archived:=null;
  else raise exception 'Operación inválida.' using errcode='22023';
  end if;
  if not next_active then
    perform private.assert_access_admin_survives(target_uuid);
    if exists(select 1 from public.delivery_assignments a join public.delivery_driver_rates r on r.id=a.rate_id where r.driver_id=target_uuid and a.status::text in ('assigned','accepted','picked_up','in_transit')) then
      raise exception 'El repartidor tiene entregas activas. Reasignalas o finalizalas antes de continuar.' using errcode='22023';
    end if;
  end if;
  update public.profiles set active=next_active, archived_at=next_archived where id=target_uuid;
  update public.delivery_drivers set active=next_active and next_archived is null and exists(
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=target_uuid and r.code='delivery' and r.active
  ) where profile_id=target_uuid;
  return jsonb_build_object('ok',true,'userId',target_uuid,'active',next_active,'archivedAt',next_archived);
end;
$$;
revoke all on function public.access_update_user_lifecycle(uuid,uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.access_update_user_lifecycle(uuid,uuid,text,boolean) to service_role;

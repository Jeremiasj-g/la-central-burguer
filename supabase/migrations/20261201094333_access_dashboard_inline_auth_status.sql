CREATE OR REPLACE FUNCTION public.get_access_management_dashboard()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'auth'
AS $function$
declare result jsonb;
begin
  if not private.is_admin() then raise exception 'No autorizado.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'users', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'fullName', p.full_name, 'email', u.email, 'phone', p.phone, 'notes', p.notes,
        'active', p.active and p.archived_at is null and (u.invited_at is null or u.email_confirmed_at is not null), 'archivedAt', p.archived_at,
        'invitedAt', u.invited_at, 'confirmationSentAt', u.confirmation_sent_at, 'emailConfirmedAt', u.email_confirmed_at,
        'accessStatus', case when p.archived_at is not null then 'archived' when u.invited_at is not null and u.email_confirmed_at is null then 'pending_activation' when not p.active then 'inactive' else 'active' end,
        'createdAt', u.created_at, 'lastSignInAt', u.last_sign_in_at,
        'roles', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'code', r.code, 'name', r.name) order by r.name) from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = p.id), '[]'::jsonb),
        'delivery', case when d.profile_id is null then null else jsonb_build_object('vehicleType', d.vehicle_type, 'active', d.active and p.active and p.archived_at is null and (u.invited_at is null or u.email_confirmed_at is not null), 'commissionPercent', dr.commission_percent) end
      ) order by p.full_name, u.email)
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.delivery_drivers d on d.profile_id = p.id
      left join lateral (select commission_percent from public.delivery_driver_rates rr where rr.driver_id = p.id and rr.valid_to is null order by rr.valid_from desc limit 1) dr on true
    ), '[]'::jsonb),
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'code', r.code, 'name', r.name, 'description', r.description, 'isSystem', r.is_system,
        'active', r.active, 'usersCount', (select count(*) from public.user_roles ur where ur.role_id = r.id),
        'permissionCodes', coalesce((select jsonb_agg(pe.code order by pe.module, pe.name) from public.role_permissions rp join public.permissions pe on pe.id = rp.permission_id where rp.role_id = r.id), '[]'::jsonb)
      ) order by r.is_system desc, r.name) from public.roles r
    ), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(jsonb_build_object('id', pe.id, 'code', pe.code, 'name', pe.name, 'module', pe.module, 'description', pe.description, 'active', pe.active) order by pe.module, pe.name)
      from public.permissions pe where pe.active = true
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$function$
;
revoke execute on function public.get_access_management_dashboard() from public, anon;
grant execute on function public.get_access_management_dashboard() to authenticated;
revoke execute on function public.admin_create_role(text,text,text,text[]) from public, anon;
grant execute on function public.admin_create_role(text,text,text,text[]) to authenticated;
revoke execute on function public.admin_update_role(uuid,text,text,text,boolean,text[]) from public, anon;
grant execute on function public.admin_update_role(uuid,text,text,text,boolean,text[]) to authenticated;
revoke execute on function public.admin_delete_role(uuid) from public, anon;
grant execute on function public.admin_delete_role(uuid) to authenticated;

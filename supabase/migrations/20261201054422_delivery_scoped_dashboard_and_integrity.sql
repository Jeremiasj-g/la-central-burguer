-- Scope costly settlement aggregates; preserve legacy dashboard contract.
CREATE OR REPLACE FUNCTION public.get_delivery_admin_dashboard_scoped(include_settlements boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'auth'
AS $function$
declare result jsonb;
begin
  if not private.is_admin() then raise exception 'No autorizado.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'unassignedOrders', (select count(*) from public.orders o where o.delivery_method = 'delivery' and o.status not in ('cancelado', 'entregado') and not exists (select 1 from public.delivery_assignments da where da.order_id = o.id and da.status <> 'cancelled')),
      'activeAssignments', (select count(*) from public.delivery_assignments where status in ('assigned', 'accepted', 'picked_up', 'in_transit')),
      'activeDrivers', (select count(*) from public.delivery_drivers d join public.profiles p on p.id = d.profile_id where d.active = true and p.active = true and p.archived_at is null and exists (select 1 from auth.users u where u.id = p.id and (u.invited_at is null or u.email_confirmed_at is not null))),
      'pendingCommission', coalesce((select sum(round((dac.delivery_fee_snapshot * coalesce(dac.commission_percent_override, r.commission_percent) / 100.0)::numeric, 2)) from public.delivery_assignments da join public.delivery_assignment_compensation dac on dac.assignment_id = da.id join public.delivery_driver_rates r on r.id = da.rate_id where da.status = 'delivered' and not exists (select 1 from public.delivery_settlement_items dsi join public.delivery_settlements ds on ds.id = dsi.settlement_id where dsi.assignment_id = da.id and ds.status = 'paid')), 0),
      'cashPending', coalesce((select sum(private.delivery_cash_due(o.id)) from public.delivery_assignments da join public.orders o on o.id = da.order_id where da.status = 'delivered' and not exists (select 1 from public.delivery_settlement_items dsi join public.delivery_settlements ds on ds.id = dsi.settlement_id where dsi.assignment_id = da.id and ds.status = 'paid')), 0)
    ),
    'drivers', coalesce((select jsonb_agg(jsonb_build_object(
      'id', d.profile_id, 'fullName', p.full_name, 'email', au.email, 'phone', p.phone, 'vehicleType', d.vehicle_type,
      'active', d.active and p.active and p.archived_at is null and au.id is not null and (au.invited_at is null or au.email_confirmed_at is not null), 'commissionPercent', current_rate.commission_percent,
      'activeAssignments', (select count(*) from public.delivery_assignments da join public.delivery_driver_rates ar on ar.id = da.rate_id where ar.driver_id = d.profile_id and da.status in ('assigned', 'accepted', 'picked_up', 'in_transit')),
      'deliveredCount', (select count(*) from public.delivery_assignments da join public.delivery_driver_rates ar on ar.id = da.rate_id where ar.driver_id = d.profile_id and da.status = 'delivered'),
      'pendingCommission', coalesce((select sum(round((dac.delivery_fee_snapshot * coalesce(dac.commission_percent_override, ar.commission_percent) / 100.0)::numeric, 2)) from public.delivery_assignments da join public.delivery_assignment_compensation dac on dac.assignment_id = da.id join public.delivery_driver_rates ar on ar.id = da.rate_id where ar.driver_id = d.profile_id and da.status = 'delivered' and not exists (select 1 from public.delivery_settlement_items dsi join public.delivery_settlements ds on ds.id = dsi.settlement_id where dsi.assignment_id = da.id and ds.status = 'paid')), 0)
    ) order by p.full_name)
    from public.delivery_drivers d join public.profiles p on p.id = d.profile_id left join auth.users au on au.id = d.profile_id
    left join lateral (select commission_percent from public.delivery_driver_rates rr where rr.driver_id = d.profile_id and rr.valid_to is null order by rr.valid_from desc limit 1) current_rate on true), '[]'::jsonb),
    'unassignedOrders', coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.id, 'deliveryMethod', o.delivery_method, 'orderCode', o.order_code, 'customerName', o.customer_name, 'customerPhone', o.customer_phone,
      'address', o.address, 'mapsUrl', o.delivery_maps_url, 'distanceKm', o.delivery_distance_km, 'deliveryCost', o.delivery_cost,
      'total', o.total, 'paymentMethod', o.payment_method, 'status', o.status, 'createdAt', o.created_at
    ) order by o.created_at asc) from public.orders o where o.delivery_method = 'delivery' and o.status not in ('cancelado', 'entregado') and not exists (select 1 from public.delivery_assignments da where da.order_id = o.id and da.status <> 'cancelled')), '[]'::jsonb),
    'assignments', coalesce((select jsonb_agg(jsonb_build_object(
      'id', da.id, 'orderId', da.order_id, 'orderCreatedAt', o.created_at, 'orderCode', o.order_code, 'customerName', o.customer_name,
      'customerPhone', o.customer_phone, 'address', o.address, 'mapsUrl', o.delivery_maps_url, 'distanceKm', o.delivery_distance_km,
      'orderTotal', o.total, 'paymentMethod', o.payment_method, 'driverId', r.driver_id, 'driverName', p.full_name, 'status', da.status,
      'deliveryFee', dac.delivery_fee_snapshot, 'commissionPercent', coalesce(dac.commission_percent_override, r.commission_percent),
      'commissionAmount', round((dac.delivery_fee_snapshot * coalesce(dac.commission_percent_override, r.commission_percent) / 100.0)::numeric, 2),
      'cashToCollect', private.delivery_cash_due(o.id),
      'assignedAt', da.assigned_at, 'acceptedAt', da.accepted_at, 'pickedUpAt', da.picked_up_at, 'inTransitAt', da.in_transit_at, 'deliveredAt', da.delivered_at
    ) order by da.assigned_at desc)
    from public.delivery_assignments da join public.delivery_assignment_compensation dac on dac.assignment_id = da.id
    join public.delivery_driver_rates r on r.id = da.rate_id join public.orders o on o.id = da.order_id join public.profiles p on p.id = r.driver_id
    where da.assigned_at >= timezone('utc', now()) - interval '30 days' or da.status in ('assigned', 'accepted', 'picked_up', 'in_transit')), '[]'::jsonb),
    'settlements', case when include_settlements then coalesce((select jsonb_agg(jsonb_build_object(
      'id', q.id, 'driverId', q.driver_id, 'driverName', q.driver_name, 'periodFrom', q.period_from, 'periodTo', q.period_to,
      'status', q.status, 'notes', q.notes, 'createdAt', q.created_at, 'paidAt', q.paid_at, 'deliveries', q.deliveries,
      'commissionTotal', q.commission_total, 'cashCollected', q.cash_collected, 'netBalance', q.net_balance
    ) order by q.created_at desc)
    from (select ds.id, ds.driver_id, p.full_name as driver_name, ds.period_from, ds.period_to, ds.status, ds.notes, ds.created_at, ds.paid_at,
      count(dsi.assignment_id) as deliveries,
      coalesce(sum(round((dac.delivery_fee_snapshot * coalesce(dac.commission_percent_override, r.commission_percent) / 100.0)::numeric, 2)), 0) as commission_total,
      coalesce(sum(private.delivery_cash_due(o.id)), 0) as cash_collected,
      coalesce(sum(round((dac.delivery_fee_snapshot * coalesce(dac.commission_percent_override, r.commission_percent) / 100.0)::numeric, 2) - private.delivery_cash_due(o.id)), 0) as net_balance
      from public.delivery_settlements ds join public.profiles p on p.id = ds.driver_id
      left join public.delivery_settlement_items dsi on dsi.settlement_id = ds.id left join public.delivery_assignments da on da.id = dsi.assignment_id
      left join public.delivery_assignment_compensation dac on dac.assignment_id = da.id left join public.delivery_driver_rates r on r.id = da.rate_id
      left join public.orders o on o.id = da.order_id group by ds.id, p.full_name order by ds.created_at desc limit 50) q), '[]'::jsonb) else '[]'::jsonb end
  ) into result;
  return result;
end;
$function$
;
create or replace function public.get_delivery_admin_dashboard() returns jsonb language sql stable security invoker set search_path = '' as $$ select public.get_delivery_admin_dashboard_scoped(true); $$;
-- Lock the draft before deleting items to serialize cancel/pay.
CREATE OR REPLACE FUNCTION public.admin_cancel_delivery_settlement(settlement_uuid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
begin
  if not private.is_admin() then raise exception 'No autorizado.' using errcode = '42501'; end if;
  perform 1 from public.delivery_settlements where id = settlement_uuid and status = 'draft' for update;
  if not found then
    raise exception 'La liquidación no existe o ya está cerrada.' using errcode = 'P0001';
  end if;
  delete from public.delivery_settlement_items where settlement_id = settlement_uuid;
  update public.delivery_settlements set status = 'cancelled' where id = settlement_uuid;
end; $function$
;
CREATE OR REPLACE FUNCTION public.admin_assign_delivery(order_uuid uuid, driver_uuid uuid, note text, commission_percent_override numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare a uuid:=auth.uid(); o public.orders%rowtype; r public.delivery_driver_rates%rowtype; x uuid; xd uuid; xs public.delivery_assignment_status; n uuid; ov numeric(5,2);
begin
 if not private.is_admin() then raise exception 'No autorizado.' using errcode='42501'; end if;
 if commission_percent_override is not null and (commission_percent_override<0 or commission_percent_override>100) then raise exception 'La comisión debe estar entre 0 y 100.' using errcode='22023'; end if;
 ov:=case when commission_percent_override is null then null else round(commission_percent_override::numeric,2) end;
 select * into o from public.orders where id=order_uuid for update;
 if not found then raise exception 'Pedido no encontrado.' using errcode='P0001'; end if;
 if (o.created_at at time zone coalesce((select nullif(timezone,'') from public.business_config where id=1),'America/Argentina/Buenos_Aires'))::date is distinct from (now() at time zone coalesce((select nullif(timezone,'') from public.business_config where id=1),'America/Argentina/Buenos_Aires'))::date then raise exception 'Solo se pueden asignar pedidos creados hoy.' using errcode='22023'; end if;
 if o.delivery_method<>'delivery' or o.status in ('cancelado','entregado') then raise exception 'El pedido no admite asignación.' using errcode='22023'; end if;
 if not exists(select 1 from public.delivery_drivers d join public.profiles p on p.id=d.profile_id join public.user_roles u on u.user_id=d.profile_id join public.roles q on q.id=u.role_id where d.profile_id=driver_uuid and d.active and p.active and p.archived_at is null and q.code='delivery' and q.active and exists(select 1 from auth.users au where au.id=p.id and (au.invited_at is null or au.email_confirmed_at is not null))) then raise exception 'El repartidor no está disponible.' using errcode='P0001'; end if;
 select * into r from public.delivery_driver_rates where driver_id=driver_uuid and valid_from<=now() and (valid_to is null or valid_to>now()) order by valid_from desc limit 1;
 if r.id is null then raise exception 'El repartidor no tiene una comisión vigente.' using errcode='P0001'; end if;
 select d.id,rr.driver_id,d.status into x,xd,xs from public.delivery_assignments d join public.delivery_driver_rates rr on rr.id=d.rate_id where d.order_id=order_uuid and d.status not in ('cancelled','rejected_by_customer') order by d.assigned_at desc limit 1 for update of d;
 if x is not null and xd=driver_uuid then
   if xs not in ('assigned','accepted') and ov is distinct from (select commission_percent_override from public.delivery_assignment_compensation where assignment_id=x) then raise exception 'La comisión no puede modificarse una vez retirado el pedido.' using errcode='22023'; end if;
   if xs in ('assigned','accepted') then update public.delivery_assignment_compensation set commission_percent_override=ov where assignment_id=x; end if;
   return x;
 end if;
 if x is not null then update public.delivery_assignments set status='cancelled',cancelled_at=now(),cancellation_reason=coalesce(nullif(btrim(note),''),'Reasignación administrativa') where id=x; insert into public.delivery_assignment_events(assignment_id,status,actor_id,note) values(x,'cancelled',a,coalesce(nullif(btrim(note),''),'Reasignación administrativa')); end if;
 insert into public.delivery_assignments(order_id,rate_id,status,assigned_by) values(order_uuid,r.id,'assigned',a) returning id into n;
 insert into public.delivery_assignment_compensation values(n,o.delivery_cost,ov,now());
 insert into public.delivery_assignment_events(assignment_id,status,actor_id,note) values(n,'assigned',a,nullif(btrim(note),''));
 return n;
end $function$
;
CREATE OR REPLACE FUNCTION public.get_delivery_driver_dashboard()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'auth'
AS $function$
declare
  driver uuid := private.current_delivery_driver_id();
  result jsonb;
begin
  if driver is null then raise exception 'No autorizado.' using errcode='42501'; end if;
  select jsonb_build_object(
    'driver', (select jsonb_build_object('id',d.profile_id,'fullName',p.full_name,'email',u.email,'phone',p.phone,'vehicleType',d.vehicle_type,'commissionPercent',r.commission_percent)
      from public.delivery_drivers d join public.profiles p on p.id=d.profile_id left join auth.users u on u.id=d.profile_id
      left join lateral (select commission_percent from public.delivery_driver_rates where driver_id=d.profile_id and valid_to is null order by valid_from desc limit 1) r on true
      where d.profile_id=driver),
    'summary', jsonb_build_object(
      'activeAssignments',(select count(*) from public.delivery_assignments da join public.delivery_driver_rates r on r.id=da.rate_id where r.driver_id=driver and da.status in ('assigned','accepted','picked_up','in_transit')),
      'todayCommission',coalesce((select sum(round(dac.delivery_fee_snapshot*coalesce(dac.commission_percent_override,r.commission_percent)/100.0,2)) from public.delivery_assignments da join public.delivery_assignment_compensation dac on dac.assignment_id=da.id join public.delivery_driver_rates r on r.id=da.rate_id where r.driver_id=driver and da.status='delivered' and da.delivered_at>=date_trunc('day', now(), coalesce((select nullif(timezone,'') from public.business_config where id=1),'America/Argentina/Buenos_Aires'))),0),
      'monthCommission',coalesce((select sum(round(dac.delivery_fee_snapshot*coalesce(dac.commission_percent_override,r.commission_percent)/100.0,2)) from public.delivery_assignments da join public.delivery_assignment_compensation dac on dac.assignment_id=da.id join public.delivery_driver_rates r on r.id=da.rate_id where r.driver_id=driver and da.status='delivered' and da.delivered_at>=date_trunc('month', now(), coalesce((select nullif(timezone,'') from public.business_config where id=1),'America/Argentina/Buenos_Aires'))),0),
      'pendingCommission',coalesce((select sum(round(dac.delivery_fee_snapshot*coalesce(dac.commission_percent_override,r.commission_percent)/100.0,2)) from public.delivery_assignments da join public.delivery_assignment_compensation dac on dac.assignment_id=da.id join public.delivery_driver_rates r on r.id=da.rate_id where r.driver_id=driver and da.status='delivered' and not exists(select 1 from public.delivery_settlement_items i join public.delivery_settlements s on s.id=i.settlement_id where i.assignment_id=da.id and s.status='paid')),0),
      'cashPending',coalesce((select sum(private.delivery_cash_due(o.id)) from public.delivery_assignments da join public.delivery_driver_rates r on r.id=da.rate_id join public.orders o on o.id=da.order_id where r.driver_id=driver and da.status='delivered' and not exists(select 1 from public.delivery_settlement_items i join public.delivery_settlements s on s.id=i.settlement_id where i.assignment_id=da.id and s.status='paid')),0)
    ),
    'activeAssignments',coalesce((select jsonb_agg(jsonb_build_object('id',da.id,'orderId',da.order_id,'orderCode',o.order_code,'customerName',o.customer_name,'customerPhone',o.customer_phone,'address',o.address,'mapsUrl',o.delivery_maps_url,'distanceKm',coalesce(o.delivery_route_distance_km,o.delivery_distance_km),'routeDistanceKm',o.delivery_route_distance_km,'straightDistanceKm',o.delivery_straight_distance_km,'routeDurationSeconds',o.delivery_route_duration_seconds,'routeProvider',o.delivery_route_provider,'travelMode',o.delivery_travel_mode,'routeVia',o.delivery_route_via,'routeQuotedAt',o.delivery_route_quoted_at,'orderTotal',o.total,'paymentMethod',o.payment_method,'notes',o.notes,'status',da.status,'deliveryFee',dac.delivery_fee_snapshot,'commissionPercent',coalesce(dac.commission_percent_override,r.commission_percent),'commissionAmount',round(dac.delivery_fee_snapshot*coalesce(dac.commission_percent_override,r.commission_percent)/100.0,2),'cashToCollect',private.delivery_cash_due(o.id),'assignedAt',da.assigned_at) order by da.assigned_at) from public.delivery_assignments da join public.delivery_assignment_compensation dac on dac.assignment_id=da.id join public.delivery_driver_rates r on r.id=da.rate_id join public.orders o on o.id=da.order_id where r.driver_id=driver and da.status in ('assigned','accepted','picked_up','in_transit')),'[]'::jsonb),
    'recentDeliveries',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'orderCode',x.order_code,'customerName',x.customer_name,'commissionAmount',x.commission_amount,'cashToCollect',x.cash_to_collect,'deliveredAt',x.delivered_at) order by x.delivered_at desc) from (select da.id,o.order_code,o.customer_name,round(dac.delivery_fee_snapshot*coalesce(dac.commission_percent_override,r.commission_percent)/100.0,2) commission_amount,private.delivery_cash_due(o.id) cash_to_collect,da.delivered_at from public.delivery_assignments da join public.delivery_assignment_compensation dac on dac.assignment_id=da.id join public.delivery_driver_rates r on r.id=da.rate_id join public.orders o on o.id=da.order_id where r.driver_id=driver and da.status='delivered' order by da.delivered_at desc limit 20)x),'[]'::jsonb),
    'settlements',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'periodFrom',x.period_from,'periodTo',x.period_to,'status',x.status,'createdAt',x.created_at,'paidAt',x.paid_at,'deliveries',x.deliveries,'commissionTotal',x.commission_total,'cashCollected',x.cash_collected,'netBalance',x.net_balance) order by x.created_at desc) from (select s.id,s.period_from,s.period_to,s.status,s.created_at,s.paid_at,count(i.assignment_id) deliveries,coalesce(sum(round(dac.delivery_fee_snapshot*coalesce(dac.commission_percent_override,r.commission_percent)/100.0,2)),0) commission_total,coalesce(sum(private.delivery_cash_due(o.id)),0) cash_collected,coalesce(sum(round(dac.delivery_fee_snapshot*coalesce(dac.commission_percent_override,r.commission_percent)/100.0,2)-private.delivery_cash_due(o.id)),0) net_balance from public.delivery_settlements s left join public.delivery_settlement_items i on i.settlement_id=s.id left join public.delivery_assignments da on da.id=i.assignment_id left join public.delivery_assignment_compensation dac on dac.assignment_id=da.id left join public.delivery_driver_rates r on r.id=da.rate_id left join public.orders o on o.id=da.order_id where s.driver_id=driver group by s.id order by s.created_at desc limit 20)x),'[]'::jsonb)
  ) into result;
  return result;
end; $function$
;
create or replace function public.admin_create_delivery_settlement_for_dates(driver_uuid uuid, from_date date, to_date date, settlement_notes text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare business_tz text;
begin
  if not coalesce(private.is_admin(),false) then raise exception 'No autorizado.' using errcode='42501'; end if;
  select nullif(timezone,'') into business_tz from public.business_config where id=1;
  business_tz := coalesce(business_tz,'America/Argentina/Buenos_Aires');
  if from_date is null or to_date is null or to_date < from_date or to_date > (now() at time zone business_tz)::date then
    raise exception 'Período de liquidación inválido. No puede superar el día de hoy.' using errcode='22023';
  end if;
  return public.admin_create_delivery_settlement(driver_uuid, from_date::timestamp at time zone business_tz, (to_date+1)::timestamp at time zone business_tz, settlement_notes);
end;
$$;
revoke execute on function public.get_delivery_admin_dashboard_scoped(boolean) from public, anon;
grant execute on function public.get_delivery_admin_dashboard_scoped(boolean) to authenticated;
revoke execute on function public.get_delivery_admin_dashboard() from public, anon;
grant execute on function public.get_delivery_admin_dashboard() to authenticated;
revoke execute on function public.admin_create_delivery_settlement_for_dates(uuid,date,date,text) from public, anon;
grant execute on function public.admin_create_delivery_settlement_for_dates(uuid,date,date,text) to authenticated;
revoke execute on function public.admin_assign_delivery(uuid,uuid,text) from public, anon;
grant execute on function public.admin_assign_delivery(uuid,uuid,text) to authenticated;
revoke execute on function public.admin_assign_delivery(uuid,uuid,text,numeric) from public, anon;
grant execute on function public.admin_assign_delivery(uuid,uuid,text,numeric) to authenticated;
revoke execute on function public.admin_cancel_delivery_assignment(uuid,text) from public, anon;
grant execute on function public.admin_cancel_delivery_assignment(uuid,text) to authenticated;
revoke execute on function public.admin_create_delivery_settlement(uuid,timestamptz,timestamptz,text) from public, anon;
grant execute on function public.admin_create_delivery_settlement(uuid,timestamptz,timestamptz,text) to authenticated;
revoke execute on function public.admin_cancel_delivery_settlement(uuid) from public, anon;
grant execute on function public.admin_cancel_delivery_settlement(uuid) to authenticated;
revoke execute on function public.admin_mark_delivery_settlement_paid(uuid) from public, anon;
grant execute on function public.admin_mark_delivery_settlement_paid(uuid) to authenticated;
revoke execute on function public.admin_delivery_cash_pending_details() from public, anon;
grant execute on function public.admin_delivery_cash_pending_details() to authenticated;
revoke execute on function public.admin_set_delivery_driver_rate(uuid,numeric) from public, anon;
grant execute on function public.admin_set_delivery_driver_rate(uuid,numeric) to authenticated;
revoke execute on function public.driver_advance_delivery(uuid,public.delivery_assignment_status,text) from public, anon;
grant execute on function public.driver_advance_delivery(uuid,public.delivery_assignment_status,text) to authenticated;
revoke execute on function public.driver_reject_delivery(uuid,text) from public, anon;
grant execute on function public.driver_reject_delivery(uuid,text) to authenticated;
revoke execute on function public.get_delivery_driver_dashboard() from public, anon;
grant execute on function public.get_delivery_driver_dashboard() to authenticated;
revoke execute on function public.get_delivery_driver_delivery_detail(uuid) from public, anon;
grant execute on function public.get_delivery_driver_delivery_detail(uuid) to authenticated;
revoke execute on function public.get_delivery_driver_route_metadata(uuid[]) from public, anon;
grant execute on function public.get_delivery_driver_route_metadata(uuid[]) to authenticated;

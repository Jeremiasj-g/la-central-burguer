CREATE OR REPLACE FUNCTION public.get_delivery_admin_history_filtered(p_page integer, p_page_size integer, p_query text, p_status text, p_sort text, p_direction text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_size integer := greatest(1, least(10, coalesce(p_page_size, 10)));
  v_result jsonb;
  v_query text := translate(lower(left(btrim(coalesce(p_query,'')),200)), 'áéíóúüñ', 'aeiouun');
  v_access jsonb := public.get_current_access_context();
begin
  if not coalesce((v_access->>'active')::boolean and (v_access->'roles' ? 'admin'), false) then
    raise exception 'No autorizado.' using errcode = '42501';
  end if;
  if p_sort not in ('assignedAt','orderCode','driverName','status','orderTotal','commissionAmount') or p_direction not in ('asc','desc') or p_sort is null or p_direction is null then
    raise exception 'Orden de historial inválido.' using errcode='22023';
  end if;
  if coalesce(p_status,'') not in ('','assigned','accepted','picked_up','in_transit','rejected_by_customer','delivered','cancelled') then
    raise exception 'Estado de historial inválido.' using errcode='22023';
  end if;
  if v_query='' and coalesce(p_status,'')='' and p_sort='assignedAt' and p_direction='desc' then
    return public.get_delivery_admin_history(v_page,v_size);
  end if;
  with matched as materialized (
    select a.id, row_number() over (order by
      case when p_sort='assignedAt' and p_direction='asc' then a.assigned_at end asc nulls last,
      case when p_sort='assignedAt' and p_direction='desc' then a.assigned_at end desc nulls last,
      case when p_sort='orderCode' and p_direction='asc' then lower(o.order_code) end asc nulls last,
      case when p_sort='orderCode' and p_direction='desc' then lower(o.order_code) end desc nulls last,
      case when p_sort='driverName' and p_direction='asc' then lower(p.full_name) end asc nulls last,
      case when p_sort='driverName' and p_direction='desc' then lower(p.full_name) end desc nulls last,
      case when p_sort='status' and p_direction='asc' then a.status::text end asc nulls last,
      case when p_sort='status' and p_direction='desc' then a.status::text end desc nulls last,
      case when p_sort='orderTotal' and p_direction='asc' then o.total end asc nulls last,
      case when p_sort='orderTotal' and p_direction='desc' then o.total end desc nulls last,
      case when p_sort='commissionAmount' and p_direction='asc' then round(coalesce(c.delivery_fee_snapshot,o.delivery_cost,0)*coalesce(c.commission_percent_override,r.commission_percent,0)/100,2) end asc nulls last,
      case when p_sort='commissionAmount' and p_direction='desc' then round(coalesce(c.delivery_fee_snapshot,o.delivery_cost,0)*coalesce(c.commission_percent_override,r.commission_percent,0)/100,2) end desc nulls last,
      a.assigned_at desc,
      a.id desc) as position
    from public.delivery_assignments a
    left join public.orders o on o.id=a.order_id
    left join public.delivery_driver_rates r on r.id=a.rate_id
    left join public.profiles p on p.id=r.driver_id
    left join public.delivery_assignment_compensation c on c.assignment_id=a.id
    where (coalesce(p_status,'')='' or a.status::text=p_status)
      and (v_query='' or strpos(translate(lower(concat_ws(' ',o.order_code,o.customer_name,o.customer_phone,o.address,p.full_name)), 'áéíóúüñ','aeiouun'),v_query)>0)
  ), page_rows as (
    select a.*, m.position from matched m
    join public.delivery_assignments a on a.id=m.id
    order by m.position limit v_size offset ((v_page::bigint - 1) * v_size)
  ), details as (
    select a.id, a.assigned_at, a.position,
      jsonb_build_object(
        'id', a.id, 'orderId', a.order_id,
        'orderCode', coalesce(o.order_code, 'Sin código'),
        'orderStatus', coalesce(o.status::text, '—'),
        'orderCreatedAt', coalesce(o.created_at, a.assigned_at),
        'customerName', coalesce(o.customer_name, 'Sin cliente'),
        'customerPhone', coalesce(o.customer_phone, 'Sin teléfono'),
        'address', o.address, 'mapsUrl', o.delivery_maps_url,
        'distanceKm', o.delivery_distance_km,
        'routeDistanceKm', o.delivery_route_distance_km,
        'straightDistanceKm', o.delivery_straight_distance_km,
        'routeDurationSeconds', o.delivery_route_duration_seconds,
        'routeProvider', o.delivery_route_provider, 'travelMode', o.delivery_travel_mode,
        'routeVia', o.delivery_route_via,
        'subtotal', coalesce(o.subtotal, 0), 'orderTotal', coalesce(o.total, 0),
        'deliveryFee', coalesce(c.delivery_fee_snapshot, o.delivery_cost, 0),
        'paymentMethod', coalesce(o.payment_method::text, 'efectivo'),
        'driverId', coalesce(r.driver_id::text, ''),
        'driverName', coalesce(p.full_name, 'Repartidor no disponible'),
        'vehicleType', coalesce(d.vehicle_type::text, 'otro'),
        'status', a.status,
        'commissionPercent', coalesce(c.commission_percent_override, r.commission_percent, 0),
        'commissionAmount', round(coalesce(c.delivery_fee_snapshot, o.delivery_cost, 0)
          * coalesce(c.commission_percent_override, r.commission_percent, 0) / 100, 2),
        'cashToCollect', coalesce(pp.cash_amount, case when o.payment_method = 'efectivo' then o.total else 0 end, 0),
        'assignedAt', a.assigned_at, 'acceptedAt', a.accepted_at,
        'pickedUpAt', a.picked_up_at, 'inTransitAt', a.in_transit_at,
        'deliveredAt', a.delivered_at, 'rejectedAt', a.rejected_at,
        'rejectionReason', a.rejection_reason, 'cancelledAt', a.cancelled_at,
        'cancellationReason', a.cancellation_reason,
        'settlementId', si.settlement_id, 'settlementStatus', s.status,
        'settlementPaidAt', s.paid_at,
        'events', coalesce(ev.items, '[]'::jsonb)
      ) as item
    from page_rows a
    left join public.orders o on o.id = a.order_id
    left join public.order_payment_plans pp on pp.order_id = a.order_id
    left join public.delivery_driver_rates r on r.id = a.rate_id
    left join public.profiles p on p.id = r.driver_id
    left join public.delivery_drivers d on d.profile_id = r.driver_id
    left join public.delivery_assignment_compensation c on c.assignment_id = a.id
    left join public.delivery_settlement_items si on si.assignment_id = a.id
    left join public.delivery_settlements s on s.id = si.settlement_id
    left join lateral (
      select jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note,
        'actorId', e.actor_id, 'createdAt', e.created_at) order by e.created_at, e.id) as items
      from public.delivery_assignment_events e where e.assignment_id = a.id
    ) ev on true
  )
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(item order by position) from details), '[]'::jsonb),
    'total', (select count(*) from matched),
    'page', v_page, 'pageSize', v_size
  ) into v_result;
  return v_result;
end;
$function$
;
revoke all on function public.get_delivery_admin_history_filtered(integer,integer,text,text,text,text) from public,anon;
grant execute on function public.get_delivery_admin_history_filtered(integer,integer,text,text,text,text) to authenticated;

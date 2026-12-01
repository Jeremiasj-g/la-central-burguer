-- Delivery history: paginate before joining; preserve snapshots and existing cash-plan semantics.
-- Rollback: restore the previous service and DROP FUNCTION public.get_delivery_admin_history(integer, integer).
create or replace function public.get_delivery_admin_history(p_page integer default 1, p_page_size integer default 10)
returns jsonb
language plpgsql stable security invoker
set search_path = ''
as $$
declare
  v_page integer := greatest(1, coalesce(p_page, 1));
  v_size integer := greatest(1, least(10, coalesce(p_page_size, 10)));
  v_result jsonb;
  v_access jsonb := public.get_current_access_context();
begin
  if not coalesce((v_access->>'active')::boolean and (v_access->'roles' ? 'admin'), false) then
    raise exception 'No autorizado.' using errcode = '42501';
  end if;
  with page_rows as (
    select a.* from public.delivery_assignments a
    order by a.assigned_at desc, a.id desc
    limit v_size offset ((v_page::bigint - 1) * v_size)
  ), details as (
    select a.id, a.assigned_at,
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
    'rows', coalesce((select jsonb_agg(item order by assigned_at desc, id desc) from details), '[]'::jsonb),
    'total', (select count(*) from public.delivery_assignments),
    'page', v_page, 'pageSize', v_size
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_delivery_admin_history(integer, integer) from public, anon;
grant execute on function public.get_delivery_admin_history(integer, integer) to authenticated;

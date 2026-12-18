-- Read-only private metrics. Same gross revenue definition as Reportes.
-- No provider, service key, telemetry payload or chat history.
create function public.assistant_private_metrics(
  p_kind text,p_from date,p_to date,p_metric text,p_limit integer
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  access_context jsonb;
  from_ts timestamptz;
  to_ts timestamptz;
  base jsonb;
  output jsonb;
begin
  if current_user<>'authenticated' or auth.uid() is null then
    raise exception 'Acceso denegado.' using errcode='42501';
  end if;
  access_context:=public.get_current_access_context();
  if access_context->'active' is distinct from 'true'::jsonb
    or not coalesce((access_context->'roles') ? 'admin',false) then
    raise exception 'Acceso denegado.' using errcode='42501';
  end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
    or p_from<date '0001-01-01' or p_to>(now() at time zone 'America/Argentina/Buenos_Aires')::date
    or p_to-p_from not between 0 and 365
    or p_kind is null or p_kind not in ('summary','ranking')
    or (p_kind='summary' and (p_metric is not null or p_limit is not null))
    or (p_kind='ranking' and (p_metric is null or p_metric not in ('amount','orders') or p_limit is null or p_limit not between 1 and 20))
  then raise exception 'Consulta inválida.' using errcode='22023'; end if;
  from_ts:=p_from::timestamp at time zone 'America/Argentina/Buenos_Aires';
  to_ts:=(p_to+1)::timestamp at time zone 'America/Argentina/Buenos_Aires';
  base:=jsonb_build_object('kind',p_kind,'classification','private','source','orders-v1','currency','ARS','from',p_from,'to',p_to);
  if p_kind='summary' then
    select jsonb_build_object(
      'grossAmountArs',coalesce(sum(o.total) filter(where o.status<>'cancelado'),0),
      'validOrders',count(*) filter(where o.status<>'cancelado'),
      'cancelledOrders',count(*) filter(where o.status='cancelado'),
      'linkedCustomers',count(distinct o.customer_id) filter(where o.status<>'cancelado'),
      'unlinkedOrders',count(*) filter(where o.status<>'cancelado' and o.customer_id is null)
    ) into output from public.orders o where o.created_at>=from_ts and o.created_at<to_ts;
  else
    with valid as materialized (
      select o.customer_id,o.total from public.orders o
      where o.created_at>=from_ts and o.created_at<to_ts and o.status<>'cancelado'
    ), grouped as (
      select v.customer_id,count(*) as orders,sum(v.total) as amount
      from valid v where v.customer_id is not null group by v.customer_id
    ), ranked as (
      select g.customer_id,g.orders,g.amount,coalesce(nullif(btrim(c.full_name),''),'Cliente sin nombre') as name
      from grouped g join public.customers c on c.id=g.customer_id
      order by case when p_metric='amount' then g.amount else g.orders end desc,g.customer_id
      limit p_limit
    )
    select jsonb_build_object('metric',p_metric,'limit',p_limit,
      'matchingCustomers',(select count(*) from grouped),
      'unlinkedOrders',(select count(*) from valid where customer_id is null),
      'rows',coalesce((select jsonb_agg(jsonb_build_object('customer',left(name,300),'amountArs',amount,'orderCount',orders)
        order by case when p_metric='amount' then amount else orders end desc,customer_id) from ranked),'[]'::jsonb))
    into output;
  end if;
  return base||output;
end;
$$;
revoke all on function public.assistant_private_metrics(text,date,date,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.assistant_private_metrics(text,date,date,text,integer) to authenticated;

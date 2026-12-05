create or replace function public.admin_pedidosya_report_sorted(p_from date,p_to date,p_search text,p_status text,p_page integer,p_sort text,p_desc boolean,p_size integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) then raise exception 'Acceso denegado' using errcode='42501'; end if;
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>366 or p_page is null or p_page<1 or p_page>100000 or p_size is null or p_size not between 1 and 200 or p_sort is null or p_sort not in ('external_id','ordered_on','status_label','gross','estimated_net','order_code') or p_desc is null then raise exception 'Período o página inválidos'; end if;
 with filtered as materialized (
 select o.id,o.store,o.external_id,o.ordered_on,o.status,o.status_label,o.preparation_minutes,o.delivery_minutes,o.pickup_delivery_minutes,o.cancellation_reason,o.internal_order_id, i.raw_description, a.order_code,
 f.gross,f.store_discount,f.advertising,f.taxes,f.commission,f.online_fee,f.operational_fee,f.other_fee,f.payout,f.cash,f.debt,
 case when f.gross is not null and f.store_discount is not null and f.advertising is not null and f.taxes is not null and f.commission is not null and f.online_fee is not null and f.operational_fee is not null
 then f.gross-f.store_discount-f.advertising-f.taxes-f.commission-f.online_fee-f.operational_fee-coalesce(f.other_fee,0) end as estimated_net,
 case when f.payout is not null and f.cash is not null and f.debt is not null then f.payout+f.cash-f.debt end as reported_net,
 case when a.status='entregado' and c.item_count>0 and c.item_count=c.cost_count then c.cost end as cost
 from public.pedidosya_orders o join public.pedidosya_order_financials f on f.order_id=o.id
 left join public.pedidosya_order_items i on i.order_id=o.id left join public.orders a on a.id=o.internal_order_id
 left join lateral (select count(*) item_count,count(total_cost_snapshot) filter(where cost_snapshot_status='complete') cost_count,sum(total_cost_snapshot) cost from public.order_items oi where oi.order_id=a.id) c on true
 where o.ordered_on between p_from and p_to and (coalesce(p_status,'all')='all' or o.status=p_status)
 and (coalesce(p_search,'')='' or strpos(translate(lower(o.external_id||' '||o.store||' '||coalesce(i.raw_description,'')),'áéíóúüñ','aeiouun'),translate(lower(p_search),'áéíóúüñ','aeiouun'))>0)
 ), stats as (
 select count(*) total,count(*) filter(where status='delivered') delivered,count(*) filter(where status='cancelled') cancelled,
 count(gross) filter(where status='delivered') gross_count,sum(gross) filter(where status='delivered') gross,
 count(estimated_net) filter(where status='delivered') net_count,sum(estimated_net) filter(where status='delivered') estimated_net,
 sum(gross) filter(where status='delivered' and estimated_net is not null) net_gross,
 count(reported_net) filter(where status='delivered') reported_count,sum(reported_net) filter(where status='delivered') reported_net,
 sum(payout) filter(where status='delivered') payout,sum(cash) filter(where status='delivered') cash,sum(debt) filter(where status='delivered') debt,
 sum(store_discount) filter(where status='delivered') store_discount,sum(advertising) filter(where status='delivered') advertising,sum(taxes) filter(where status='delivered') taxes,sum(commission) filter(where status='delivered') commission,sum(online_fee) filter(where status='delivered') online_fee,sum(operational_fee) filter(where status='delivered') operational_fee,sum(other_fee) filter(where status='delivered') other_fee,
 avg(preparation_minutes) filter(where status='delivered') preparation_minutes,avg(delivery_minutes) filter(where status='delivered') delivery_minutes,avg(pickup_delivery_minutes) filter(where status='delivered') pickup_delivery_minutes,
 count(cost) filter(where status='delivered' and estimated_net is not null) margin_count,sum(estimated_net-cost) filter(where status='delivered' and estimated_net is not null and cost is not null) contribution,
 count(internal_order_id) filter(where status='delivered') linked
 from filtered
 ), ranked as (select *,row_number() over(order by case when p_sort='external_id' and p_desc then lower(external_id) end desc nulls last,
 case when p_sort='external_id' and not p_desc then lower(external_id) end asc nulls last,
 case when p_sort='ordered_on' and p_desc then ordered_on end desc nulls last,
 case when p_sort='ordered_on' and not p_desc then ordered_on end asc nulls last,
 case when p_sort='status_label' and p_desc then lower(status_label) end desc nulls last,
 case when p_sort='status_label' and not p_desc then lower(status_label) end asc nulls last,
 case when p_sort='gross' and p_desc then gross end desc nulls last,
 case when p_sort='gross' and not p_desc then gross end asc nulls last,
 case when p_sort='estimated_net' and p_desc then estimated_net end desc nulls last,
 case when p_sort='estimated_net' and not p_desc then estimated_net end asc nulls last,
 case when p_sort='order_code' and p_desc then lower(order_code) end desc nulls last,
 case when p_sort='order_code' and not p_desc then lower(order_code) end asc nulls last,id desc) as sort_position from filtered), page_rows as (select * from ranked order by sort_position limit p_size offset ((p_page-1)*p_size))
 select jsonb_build_object('stats',(select to_jsonb(stats) from stats),'rows',coalesce((select jsonb_agg(to_jsonb(page_rows)-'sort_position' order by sort_position) from page_rows),'[]'::jsonb)) into result;
 return result;
end $$;
revoke execute on function public.admin_pedidosya_report_sorted(date,date,text,text,integer,text,boolean,integer) from public,anon;
grant execute on function public.admin_pedidosya_report_sorted(date,date,text,text,integer,text,boolean,integer) to authenticated;

-- Administrative order listing: bounded response, literal accent-insensitive search,
-- stable sort and counts from the same snapshot. No historical data changes.
create or replace function public.admin_orders_page(p_search text default '',p_status text default 'all',p_delivery text default 'all',p_sort text default 'date',p_desc boolean default true,p_page integer default 1)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb; needle text:=lower(public.unaccent(btrim(coalesce(p_search,''))));
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'No autorizado.' using errcode='42501';end if;
 if length(needle)>200 or p_status is null or p_status not in ('all','pendiente','aceptado','en_preparacion','listo','en_camino','entregado','cancelado')
 or p_delivery is null or p_delivery not in ('all','delivery','retiro_local')
 or p_sort is null or p_sort not in ('code','customer','status','date','total') or p_desc is null or p_page is null or p_page not between 1 and 100000 then
 raise exception 'Filtros de pedidos inválidos.' using errcode='22023';end if;
 with filtered as materialized (
 select o.* from public.orders o where (p_status='all' or o.status::text=p_status)
 and (p_delivery='all' or o.delivery_method::text=p_delivery)
 and (needle='' or strpos(lower(public.unaccent(o.order_code)),needle)>0 or strpos(lower(public.unaccent(o.customer_name)),needle)>0 or strpos(coalesce(o.customer_phone,''),needle)>0)
 ), counts as (
 select count(*) n,count(*) filter(where status='aceptado') accepted,count(*) filter(where status='cancelado') cancelled from filtered
 ), bounded as (
 select least(p_page,greatest(1,ceil(n/10.0)::integer)) page from counts
 ), paged as (
 select f.*,row_number() over(order by
 case when p_sort='code' and not p_desc then f.order_code end asc,
 case when p_sort='code' and p_desc then f.order_code end desc,
 case when p_sort='customer' and not p_desc then lower(public.unaccent(f.customer_name)) end asc,
 case when p_sort='customer' and p_desc then lower(public.unaccent(f.customer_name)) end desc,
 case when p_sort='status' and not p_desc then f.status::text end asc,
 case when p_sort='status' and p_desc then f.status::text end desc,
 case when p_sort='date' and not p_desc then f.created_at end asc,
 case when p_sort='date' and p_desc then f.created_at end desc,
 case when p_sort='total' and not p_desc then f.total end asc,
 case when p_sort='total' and p_desc then f.total end desc,
 f.created_at desc,f.id asc) as position
 from filtered f
 )
 select jsonb_build_object('total',c.n,'accepted',c.accepted,'cancelled',c.cancelled,'page',b.page,'rows',
 coalesce((select jsonb_agg(jsonb_build_object('order',to_jsonb(p)-'position','items',coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at,i.id) from public.order_items i where i.order_id=p.id),'[]'::jsonb)) order by p.position) from paged p where p.position between (b.page-1)*10+1 and b.page*10),'[]'::jsonb))
 into result from counts c cross join bounded b;
 return result;
end $$;
revoke execute on function public.admin_orders_page(text,text,text,text,boolean,integer) from public,anon;
grant execute on function public.admin_orders_page(text,text,text,text,boolean,integer) to authenticated;

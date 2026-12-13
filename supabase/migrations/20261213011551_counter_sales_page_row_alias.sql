CREATE OR REPLACE FUNCTION public.admin_counter_sales_page(p_search text DEFAULT ''::text, p_status text DEFAULT 'all'::text, p_payment text DEFAULT 'all'::text, p_mode text DEFAULT 'all'::text, p_sort text DEFAULT 'date'::text, p_desc boolean DEFAULT true, p_page integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare response jsonb; needle text:=lower(public.unaccent(btrim(coalesce(p_search,''))));
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'No autorizado.' using errcode='42501';end if;
 if length(needle)>200 or p_status is null or p_status not in ('all','entregado','cancelado') or p_payment is null or p_payment not in ('all','efectivo','transferencia','combinado') or p_mode is null or p_mode not in ('all','takeaway','dine_in') or p_sort is null or p_sort not in ('date','code','customer','payment','units','total','status') or p_desc is null or p_page is null or p_page not between 1 and 100000 then raise exception 'Filtros inválidos.' using errcode='22023';end if;
 with filtered as (
  select o.*,coalesce(o.payment_preference,o.payment_method::text) pay,
  coalesce((select sum(i.quantity) from public.order_items i where i.order_id=o.id),0) units
  from public.orders o where o.source='admin' and o.notes like 'Venta mostrador ·%'
  and (p_status='all' or o.status::text=p_status)
  and (p_payment='all' or coalesce(o.payment_preference,o.payment_method::text)=p_payment)
  and (p_mode='all' or (p_mode='dine_in')=(split_part(o.notes,E'\n',1) like '%Comer en el local%'))
  and (needle='' or strpos(lower(public.unaccent(o.order_code)),needle)>0 or strpos(lower(public.unaccent(o.customer_name)),needle)>0 or strpos(o.customer_phone,needle)>0)
 ), numbered as (
 select f.*,row_number() over(order by
 case when p_sort='date' and not p_desc then created_at end asc,case when p_sort='date' and p_desc then created_at end desc,
 case when p_sort='code' and not p_desc then order_code end asc,case when p_sort='code' and p_desc then order_code end desc,
 case when p_sort='customer' and not p_desc then lower(public.unaccent(customer_name)) end asc,case when p_sort='customer' and p_desc then lower(public.unaccent(customer_name)) end desc,
 case when p_sort='payment' and not p_desc then pay end asc,case when p_sort='payment' and p_desc then pay end desc,
 case when p_sort='units' and not p_desc then units end asc,case when p_sort='units' and p_desc then units end desc,
 case when p_sort='total' and not p_desc then total end asc,case when p_sort='total' and p_desc then total end desc,
 case when p_sort='status' and not p_desc then status::text end asc,case when p_sort='status' and p_desc then status::text end desc,
 created_at desc,id asc) pos from filtered f
 ), counts as (select count(*) n from numbered),bounded as (select least(p_page,greatest(1,ceil(n/10.0)::int)) page,n from counts)
 select jsonb_build_object('total',b.n,'page',b.page,'rows',coalesce((select jsonb_agg(to_jsonb(sale_row)-'pos'-'pay' order by pos) from numbered sale_row where pos between (b.page-1)*10+1 and b.page*10),'[]')) into response from bounded b;
 return response;
end $function$
;

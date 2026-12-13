-- Atomic counter sales. No data backfill. Keep original prices and cost snapshots.
create table private.counter_sale_requests (
 request_key uuid primary key,
 actor_id uuid not null,
 payload jsonb not null,
 result jsonb,
 created_at timestamptz not null default now()
);
alter table private.counter_sale_requests enable row level security;
revoke all on private.counter_sale_requests from public,anon,authenticated;

create or replace function public.admin_save_counter_sale(payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
<<sale>>
declare
 actor uuid:=auth.uid(); req uuid; prior private.counter_sale_requests%rowtype;
 oid uuid; expected timestamptz; o public.orders%rowtype;
 line jsonb; p public.products%rowtype; old_item public.order_items%rowtype;
 qty integer; amount numeric; subtotal_value numeric:=0; seen uuid[]:='{}'; lines jsonb:='[]';
 code text; name_value text; phone_value text; normalized text; customer uuid;
 service_mode text; method text; sale_notes text; result jsonb;
 preview_total numeric; previous_snapshot jsonb; updated_snapshot jsonb;
begin
 if actor is null or not private.is_admin() then raise exception 'No autorizado.' using errcode='42501';end if;
 if jsonb_typeof(payload) is distinct from 'object' or jsonb_typeof(payload->'items') is distinct from 'array' then raise exception 'Seleccioná productos.' using errcode='22023';end if;
 if jsonb_array_length(payload->'items') not between 1 and 50 then raise exception 'Seleccioná entre 1 y 50 productos.' using errcode='22023';end if;
 req:=(payload->>'requestKey')::uuid;oid:=(payload->>'orderId')::uuid;expected:=(payload->>'expectedUpdatedAt')::timestamptz;
 if req is null then raise exception 'Falta identificar la operación.' using errcode='22023';end if;
 insert into private.counter_sale_requests(request_key,actor_id,payload) values(req,actor,payload) on conflict do nothing;
 if not found then
  select * into prior from private.counter_sale_requests where request_key=req;
  if prior.actor_id<>actor or prior.payload is distinct from payload then raise exception 'La operación ya fue utilizada con otros datos.' using errcode='22023';end if;
  return prior.result;
 end if;
 method:=payload->>'paymentMethod';service_mode:=payload->>'serviceMode';
 if method is null or method not in ('efectivo','transferencia','combinado') or service_mode is null or service_mode not in ('takeaway','dine_in') then raise exception 'Medio de pago o modalidad inválidos.' using errcode='22023';end if;
 name_value:=coalesce(nullif(btrim(payload->>'customerName'),''),'Venta mostrador');
 phone_value:=coalesce(nullif(btrim(payload->>'customerPhone'),''),'Sin teléfono');
 normalized:=regexp_replace(phone_value,'[^0-9]','','g');
 if length(name_value)>120 or length(phone_value)>40 or length(coalesce(payload->>'notes',''))>950 or (phone_value<>'Sin teléfono' and length(normalized)<6) then raise exception 'Revisá el nombre, teléfono y observaciones.' using errcode='22023';end if;
 if jsonb_typeof(payload->'expectedTotal') is distinct from 'number' then raise exception 'Falta el total a confirmar.' using errcode='22023';end if;
 preview_total:=(payload->>'expectedTotal')::numeric;
 if preview_total<0 or preview_total>9999999999.99 or preview_total<>round(preview_total,2) then raise exception 'Total inválido.' using errcode='22023';end if;
 if method='combinado' then
  if oid is not null then raise exception 'No se puede editar una venta mixta.' using errcode='22023';end if;
  if jsonb_typeof(payload->'transferAmount') is distinct from 'number' or (payload->>'transferAmount')::numeric<>round((payload->>'transferAmount')::numeric,2) then raise exception 'Importe inválido.' using errcode='22023';end if;
  result:=public.admin_create_mixed_counter_sale(payload);
  if (result->>'total')::numeric is distinct from preview_total then raise exception 'El precio cambió. Revisá el total antes de cobrar.' using errcode='40001';end if;
  update private.counter_sale_requests r set result=sale.result where r.request_key=req;
  return result;
 end if;
 if oid is not null then
  select * into o from public.orders where id=oid and source='admin' and notes like 'Venta mostrador ·%' and status='entregado' for update;
  if not found or expected is null or o.updated_at is distinct from expected then raise exception 'La venta cambió o fue cancelada. Volvé a abrirla.' using errcode='40001';end if;
  if o.payment_preference='combinado' or exists(select 1 from public.order_payment_plans where order_id=oid) or exists(select 1 from public.order_payment_movements where order_id=oid) then raise exception 'La venta tiene un plan o cobros registrados. No puede editarse.' using errcode='22023';end if;
  if exists(select 1 from public.order_items where order_id=oid group by product_id having count(*)>1) then raise exception 'La venta tiene renglones repetidos; no puede editarse con seguridad.' using errcode='22023';end if;
  select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at,i.id),'[]') into previous_snapshot from public.order_items i where i.order_id=oid;
 end if;
 for line in select value from jsonb_array_elements(payload->'items') order by value->>'productId' loop
  if jsonb_typeof(line) is distinct from 'object' or coalesce(line->>'quantity','') !~ '^[1-9][0-9]?$' or coalesce(line->>'productId','')='' then raise exception 'Producto o cantidad inválidos.' using errcode='22023';end if;
  qty:=(line->>'quantity')::int;
  select * into p from public.products where id=(line->>'productId')::uuid and deleted_at is null for share;
  if not found or p.id=any(seen) then raise exception 'Producto no disponible o repetido.' using errcode='22023';end if;
  seen:=array_append(seen,p.id);
  select * into old_item from public.order_items where order_id=oid and product_id=p.id for update;
  if not found and (not p.active or not p.available) then raise exception 'Producto no disponible.' using errcode='22023';end if;
  amount:=coalesce(old_item.unit_price,p.current_price);
  subtotal_value:=subtotal_value+amount*qty;
  lines:=lines||jsonb_build_array(jsonb_build_object('productId',p.id,'quantity',qty,'unitPrice',amount));
 end loop;
 if subtotal_value>9999999999.99 or subtotal_value<0 or subtotal_value is distinct from preview_total then raise exception 'El precio cambió. Revisá el total antes de cobrar.' using errcode='40001';end if;
 if phone_value<>'Sin teléfono' then
  insert into public.customers(full_name,phone,normalized_phone) values(name_value,phone_value,normalized)
   on conflict(normalized_phone) do update set full_name=excluded.full_name,phone=excluded.phone returning id into customer;
 end if;
 sale_notes:='Venta mostrador · '||case when service_mode='dine_in' then 'Comer en el local.' else 'Para llevar.' end||
  case when nullif(btrim(coalesce(payload->>'notes','')),'') is not null then E'\n'||btrim(payload->>'notes') else '' end;
 if oid is null then
  code:=public.generate_order_code();
  insert into public.orders(order_code,customer_id,customer_name,customer_phone,delivery_method,payment_method,payment_preference,subtotal,delivery_cost,status,notes,source)
  values(code,customer,name_value,phone_value,'retiro_local',method::public.payment_method_code,method,subtotal_value,0,'entregado',sale_notes,'admin') returning id into oid;
 else
  code:=o.order_code;
  delete from public.order_items where order_id=oid and (product_id is null or not(product_id=any(seen)));
  update public.orders set customer_id=customer,customer_name=name_value,customer_phone=phone_value,payment_method=method::public.payment_method_code,payment_preference=method,subtotal=subtotal_value,notes=sale_notes where id=oid;
 end if;
 for line in select value from jsonb_array_elements(lines) loop
  select * into p from public.products where id=(line->>'productId')::uuid;
  qty:=(line->>'quantity')::int;
  select * into old_item from public.order_items where order_id=oid and product_id=p.id;
  if found then
   if old_item.quantity<>qty then
    update public.order_items set quantity=qty where id=old_item.id;
    -- Existing trigger calculates current costs on quantity changes. Restore the
    -- original snapshot in this same transaction, scaling its total only.
    update public.order_items set unit_cost_snapshot=old_item.unit_cost_snapshot,
     total_cost_snapshot=case when old_item.unit_cost_snapshot is null then null else round(old_item.unit_cost_snapshot*qty,4) end,
     cost_snapshot_status=old_item.cost_snapshot_status,cost_snapshot_source=old_item.cost_snapshot_source,cost_snapshot_at=old_item.cost_snapshot_at where id=old_item.id;
   end if;
  else
   insert into public.order_items(order_id,product_id,category_id,product_name,category_name,image_url,is_promotion,quantity,unit_price)
   values(oid,p.id,p.category_id,p.name::text,(select c.name::text from public.categories c where c.id=p.category_id),p.image_url,p.is_promotion,qty,(line->>'unitPrice')::numeric);
  end if;
 end loop;
 if previous_snapshot is not null then
  select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at,i.id),'[]') into updated_snapshot from public.order_items i where i.order_id=oid;
  if updated_snapshot is distinct from previous_snapshot then
   insert into public.order_item_edit_history(order_id,edited_by,previous_subtotal,new_subtotal,previous_items,updated_items)
   values(oid,actor,o.subtotal,subtotal_value,previous_snapshot,updated_snapshot);
  end if;
 end if;
 result:=jsonb_build_object('orderId',oid,'orderCode',code,'total',subtotal_value);
 update private.counter_sale_requests r set result=sale.result where r.request_key=req;
 return result;
end $$;
revoke execute on function public.admin_save_counter_sale(jsonb) from public,anon;
grant execute on function public.admin_save_counter_sale(jsonb) to authenticated;

create or replace function public.admin_counter_sales_page(p_search text default '',p_status text default 'all',p_payment text default 'all',p_mode text default 'all',p_sort text default 'date',p_desc boolean default true,p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 select jsonb_build_object('total',b.n,'page',b.page,'rows',coalesce((select jsonb_agg(to_jsonb(n)-'pos'-'pay' order by pos) from numbered n where pos between (b.page-1)*10+1 and b.page*10),'[]')) into response from bounded b;
 return response;
end $$;
revoke execute on function public.admin_counter_sales_page(text,text,text,text,text,boolean,integer) from public,anon;
grant execute on function public.admin_counter_sales_page(text,text,text,text,text,boolean,integer) to authenticated;

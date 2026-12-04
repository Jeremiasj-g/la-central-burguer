alter table public.orders drop constraint orders_source_check;
alter table public.orders add constraint orders_source_check check(source in ('web','admin','import','pedidosya'));
alter table public.orders add constraint orders_pedidosya_channel_check check ((source='pedidosya')=(payment_method='pedidosya') and (source<>'pedidosya' or (delivery_method='retiro_local' and delivery_cost=0 and payment_preference is null and status in ('entregado','cancelado'))));
alter table public.order_payment_movements add constraint movements_local_methods_only check(method in ('efectivo','transferencia'));
create table private.pedidosya_requests(request_key uuid primary key, payload jsonb not null, order_id uuid references public.orders(id) on delete restrict);
revoke all on private.pedidosya_requests from public,anon,authenticated;
create function private.guard_pedidosya_collection() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select 1 from public.orders where id=new.order_id and source='pedidosya') then raise exception 'Los pedidos de PedidosYa no admiten cobros ni repartos del local.' using errcode='22023'; end if;
 return new;
end $$;
create trigger pedidosya_no_plan before insert or update on public.order_payment_plans for each row execute function private.guard_pedidosya_collection();
create trigger pedidosya_no_payment before insert or update on public.order_payment_movements for each row execute function private.guard_pedidosya_collection();
create trigger pedidosya_no_delivery before insert or update on public.delivery_assignments for each row execute function private.guard_pedidosya_collection();
create function public.admin_save_pedidosya_sale(payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 oid uuid; req uuid; prior private.pedidosya_requests%rowtype; line jsonb; prod public.products%rowtype;
 qty integer; amount numeric; subtotal_value numeric:=0; seen uuid[]:=array[]::uuid[]; lines jsonb:='[]'; old_item public.order_items%rowtype; code text; expected timestamptz;
begin
 if not private.is_admin() then raise exception 'No autorizado.' using errcode='42501'; end if;
 if jsonb_typeof(payload) is distinct from 'object' or jsonb_typeof(payload->'items') is distinct from 'array' then raise exception 'Seleccioná productos.' using errcode='22023'; end if;
 if jsonb_array_length(payload->'items') not between 1 and 50 then raise exception 'Seleccioná entre 1 y 50 productos.' using errcode='22023'; end if;
 begin req:=(payload->>'requestKey')::uuid; oid:=(payload->>'orderId')::uuid; expected:=(payload->>'expectedUpdatedAt')::timestamptz; exception when invalid_text_representation or invalid_datetime_format then raise exception 'Referencia inválida.' using errcode='22023'; end;
 if req is null then raise exception 'Falta identificar la operación.' using errcode='22023'; end if;
 insert into private.pedidosya_requests(request_key,payload) values(req,payload) on conflict do nothing;
 if not found then
 select * into prior from private.pedidosya_requests where request_key=req;
 if prior.payload is distinct from payload then raise exception 'La operación ya fue utilizada con otros datos.' using errcode='22023'; end if;
 select order_code into code from public.orders where id=prior.order_id;
 return jsonb_build_object('orderId',prior.order_id,'orderCode',code,'total',(select total from public.orders where id=prior.order_id));
 end if;
 if oid is not null then
 perform 1 from public.orders where id=oid and source='pedidosya' and status='entregado' and updated_at=expected for update;
 if not found then raise exception 'La venta cambió o fue cancelada. Actualizá el historial.' using errcode='22023'; end if;
 end if;
 for line in select value from jsonb_array_elements(payload->'items') order by value->>'productId' loop
 if coalesce(line->>'quantity','') !~ '^[1-9][0-9]?$' or coalesce(line->>'productId','') !~ '^[0-9a-fA-F-]{36}$' then raise exception 'Producto o cantidad inválidos.' using errcode='22023'; end if;
 qty:=(line->>'quantity')::int;
 select * into prod from public.products where id=(line->>'productId')::uuid and deleted_at is null for share;
 if not found then raise exception 'Producto no disponible.' using errcode='22023'; end if;
 if prod.id=any(seen) then raise exception 'Producto duplicado.' using errcode='22023'; end if;
 seen:=array_append(seen,prod.id);
 select * into old_item from public.order_items where order_id=oid and product_id=prod.id;
 if not found and (not prod.active or not prod.available or not exists(select 1 from public.categories where id=prod.category_id and active and deleted_at is null)) then raise exception 'Producto no disponible.' using errcode='22023'; end if;
 amount:=coalesce(old_item.unit_price,prod.current_price);
 if amount is null or amount<0 then raise exception 'Precio inválido.' using errcode='22023'; end if;
 subtotal_value:=subtotal_value+amount*qty;
 lines:=lines||jsonb_build_array(jsonb_build_object('product_id',prod.id,'quantity',qty,'unit_price',amount));
 end loop;
 if subtotal_value<=0 or subtotal_value>9999999999.99 then raise exception 'Total inválido.' using errcode='22023'; end if;
 if oid is null then
 code:=public.generate_order_code();
 insert into public.orders(order_code,customer_name,customer_phone,delivery_method,payment_method,subtotal,delivery_cost,status,notes,source)
 values(code,coalesce(nullif(left(btrim(payload->>'customerName'),120),''),'PedidosYa'),'Sin teléfono','retiro_local','pedidosya',subtotal_value,0,'entregado',left(coalesce(payload->>'notes',''),1000),'pedidosya') returning id into oid;
 else
 update public.orders set subtotal=subtotal_value,customer_name=coalesce(nullif(left(btrim(payload->>'customerName'),120),''),'PedidosYa'),notes=left(coalesce(payload->>'notes',''),1000) where id=oid returning order_code into code;
 delete from public.order_items where order_id=oid and not(product_id=any(seen));
 end if;
 for line in select value from jsonb_array_elements(lines) loop
 select * into prod from public.products where id=(line->>'product_id')::uuid;
 update public.order_items set quantity=(line->>'quantity')::int where order_id=oid and product_id=prod.id and quantity is distinct from (line->>'quantity')::int;
 if not exists(select 1 from public.order_items where order_id=oid and product_id=prod.id) then
 insert into public.order_items(order_id,product_id,category_id,product_name,category_name,image_url,is_promotion,quantity,unit_price)
 values(oid,prod.id,prod.category_id,prod.name,(select name from public.categories where id=prod.category_id),prod.image_url,prod.is_promotion,(line->>'quantity')::int,(line->>'unit_price')::numeric);
 end if;
 end loop;
 update private.pedidosya_requests set order_id=oid where request_key=req;
 return jsonb_build_object('orderId',oid,'orderCode',code,'total',(select total from public.orders where id=oid));
end $$;
revoke all on function public.admin_save_pedidosya_sale(jsonb) from public,anon;
grant execute on function public.admin_save_pedidosya_sale(jsonb) to authenticated;

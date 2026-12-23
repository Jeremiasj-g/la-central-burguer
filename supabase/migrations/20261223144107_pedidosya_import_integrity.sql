-- Reject future events and incomplete corrections atomically; preserve the existing RPC contract and grants.
create or replace function public.admin_import_pedidosya(p_filename text,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare batch uuid; r jsonb; old public.pedidosya_orders%rowtype; oid uuid; ni int:=0; nu int:=0; ns int:=0; n int;
 today date := timezone('America/Argentina/Buenos_Aires',now())::date;
 previous_financials jsonb; missing_field text; event_key text; event_value text;
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) then raise exception 'Acceso denegado' using errcode='42501'; end if;
 if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Archivo inválido'; end if;
 n:=jsonb_array_length(p_rows);
 if n not between 1 and 5000 or octet_length(p_rows::text)>8000000 then raise exception 'Importá entre 1 y 5000 pedidos (máximo 8 MB de datos)'; end if;
 if exists(select 1 from jsonb_array_elements(p_rows) x group by trim(x->>'store'),trim(x->>'external_id') having count(*)>1) then raise exception 'El archivo contiene pedidos repetidos: revisá tienda y número'; end if;
 perform pg_advisory_xact_lock(hashtext('pedidosya-v2-import'));
 insert into public.pedidosya_imports(filename,row_count) values(p_filename,n) returning id into batch;
 for r in select value from jsonb_array_elements(p_rows) loop
  if coalesce(trim(r->>'store'),'')='' or coalesce(trim(r->>'external_id'),'')='' then raise exception 'Falta tienda o número de pedido'; end if;
  select * into old from public.pedidosya_orders where store=trim(r->>'store') and external_id=trim(r->>'external_id') for update;
  if old.id is not null then r:=old.source_row||r; end if;
  -- Validate the whole merged snapshot before skipping or updating it.
  if (r->>'ordered_on') is null or (r->>'ordered_on') !~ '^\d{4}-\d{2}-\d{2}$' then
   raise exception 'Pedido %: fecha del pedido inválida.',r->>'external_id';
  end if;
  if (r->>'ordered_on')::date > today then
   raise exception 'Pedido %: la fecha del pedido (%) es posterior a hoy (%, hora argentina).',r->>'external_id',r->>'ordered_on',today;
  end if;
  for event_key in select unnest(array['ordered_at','accepted_at','ready_at','picked_at','delivered_at','cancelled_at','courier_near_at']) loop
   event_value:=r->'platform_details'->>event_key;
   if event_value is null then continue; end if;
   if event_value !~ '^\d{4}-\d{2}-\d{2}[ T]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$' then
    raise exception 'Pedido %: fecha u hora de evento inválida (%).',r->>'external_id',event_key;
   end if;
   if event_value::timestamp::date > today then
    raise exception 'Pedido %: hay una fecha de evento posterior a hoy (%, hora argentina).',r->>'external_id',today;
   end if;
  end loop;
  if old.id is not null then
   -- Check the persisted ledger as well as the official source snapshot.
   select to_jsonb(f)-'order_id' into previous_financials
   from public.pedidosya_order_financials f where f.order_id=old.id;
   select label into missing_field
   from (values
    ('gross','Total parcial'),('store_discount','Descuento del local'),('advertising','Publicidad'),
    ('taxes','Impuestos'),('commission','Comisión'),('online_fee','Comisión online'),
    ('operational_fee','Gastos operativos'),('other_fee','Otros cargos'),('payout','Importe de pago'),
    ('cash','Efectivo'),('debt','Deuda'),('platform_income','Ingreso estimado')
   ) as fields(key,label)
   where (nullif(btrim(old.source_row->>key),'') is not null
          or nullif(btrim(previous_financials->>key),'') is not null)
     and nullif(btrim(r->>key),'') is null
   limit 1;
   if missing_field is null then
    select label into missing_field
    from (values
     ('minimum_fee','Tarifa mínima por pedido'),('refunds','Reembolsos a la tienda'),
     ('customer_charges','Total de cargos al cliente'),('platform_discount','Descuento financiado por PedidosYa'),
     ('platform_coupon','Cupón financiado por PedidosYa'),('store_voucher','Vale financiado por usted'),
     ('store_discount_only','Descuento financiado por usted'),('wait_fee','Tarifa por espera'),
     ('marketing_total','Total de costes de marketing'),('avoidable_cancel_fee','Tarifa de cancelación evitable'),
     ('marketing_cost','Costes de marketing'),('total_discount','Descuento total'),
     ('total_coupon','Total del cupón'),('additional_tax','Importe de impuestos')
    ) as fields(key,label)
    where nullif(btrim(old.source_row->'platform_details'->>key),'') is not null
      and nullif(btrim(r->'platform_details'->>key),'') is null
    limit 1;
   end if;
   if missing_field is not null then
    raise exception 'Pedido %: falta «%», un importe ya registrado. Descargá el reporte completo de PedidosYa y volvé a importarlo. No se guardó ningún cambio.',r->>'external_id',missing_field;
   end if;
  end if;
  if old.id is not null and old.source_row=r then ns:=ns+1; continue; end if;
  if old.id is not null then
   oid:=old.id;
   insert into public.pedidosya_order_revisions(order_id,import_id,previous_row,next_row) values(oid,batch,old.source_row,r);
   update public.pedidosya_orders set ordered_on=(r->>'ordered_on')::date,status=r->>'status',status_label=r->>'status_label',preparation_minutes=(r->>'preparation_minutes')::numeric,delivery_minutes=(r->>'delivery_minutes')::numeric,pickup_delivery_minutes=(r->>'pickup_delivery_minutes')::numeric,cancellation_reason=r->>'cancellation_reason',import_id=batch,source_row=r,updated_at=now() where id=oid;
   nu:=nu+1;
  else
   insert into public.pedidosya_orders(store,external_id,ordered_on,status,status_label,preparation_minutes,delivery_minutes,pickup_delivery_minutes,cancellation_reason,import_id,source_row)
   values(trim(r->>'store'),trim(r->>'external_id'),(r->>'ordered_on')::date,r->>'status',r->>'status_label',(r->>'preparation_minutes')::numeric,(r->>'delivery_minutes')::numeric,(r->>'pickup_delivery_minutes')::numeric,r->>'cancellation_reason',batch,r)
   returning id into oid;
   ni:=ni+1;
  end if;
  insert into public.pedidosya_order_financials(order_id,gross,store_discount,advertising,taxes,commission,online_fee,operational_fee,other_fee,payout,cash,debt)
   values(oid,(r->>'gross')::numeric,(r->>'store_discount')::numeric,(r->>'advertising')::numeric,(r->>'taxes')::numeric,(r->>'commission')::numeric,(r->>'online_fee')::numeric,(r->>'operational_fee')::numeric,(r->>'other_fee')::numeric,(r->>'payout')::numeric,(r->>'cash')::numeric,(r->>'debt')::numeric)
   on conflict(order_id) do update set gross=excluded.gross,store_discount=excluded.store_discount,advertising=excluded.advertising,taxes=excluded.taxes,commission=excluded.commission,online_fee=excluded.online_fee,operational_fee=excluded.operational_fee,other_fee=excluded.other_fee,payout=excluded.payout,cash=excluded.cash,debt=excluded.debt;
  insert into public.pedidosya_order_items(order_id,raw_description) values(oid,coalesce(r->>'articles','')) on conflict(order_id) do update set raw_description=excluded.raw_description;
 end loop;
 update public.pedidosya_imports set inserted=ni,updated=nu,skipped=ns where id=batch;
 return jsonb_build_object('inserted',ni,'updated',nu,'skipped',ns);
end $$;

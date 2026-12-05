-- External reports are an independent ledger; only explicit reconciliation links an existing sale.
create table public.pedidosya_imports (
 id uuid primary key default gen_random_uuid(), filename text not null check(length(filename) between 1 and 255),
 created_at timestamptz not null default now(), created_by uuid not null default auth.uid(),
 row_count integer not null check(row_count between 1 and 5000), inserted integer not null default 0, updated integer not null default 0, skipped integer not null default 0
);
create table public.pedidosya_orders (
 id uuid primary key default gen_random_uuid(),
 store text not null check(length(store) between 1 and 200), external_id text not null check(length(external_id) between 1 and 200),
 ordered_on date not null, status text not null check(status in ('delivered','cancelled','other')), status_label text not null,
 preparation_minutes numeric(10,2) check(preparation_minutes>=0), delivery_minutes numeric(10,2) check(delivery_minutes>=0), pickup_delivery_minutes numeric(10,2) check(pickup_delivery_minutes>=0),
 cancellation_reason text, import_id uuid not null references public.pedidosya_imports(id),
 internal_order_id uuid unique references public.orders(id) on delete restrict,
 source_row jsonb not null, updated_at timestamptz not null default now(),
 unique(store,external_id)
);
create index pedidosya_orders_date_idx on public.pedidosya_orders(ordered_on desc,id);
create table public.pedidosya_order_financials (
 order_id uuid primary key references public.pedidosya_orders(id) on delete restrict,
 gross numeric(14,2) check(gross>=0), store_discount numeric(14,2), advertising numeric(14,2), taxes numeric(14,2), commission numeric(14,2),
 online_fee numeric(14,2), operational_fee numeric(14,2), other_fee numeric(14,2), payout numeric(14,2), cash numeric(14,2), debt numeric(14,2)
);
create table public.pedidosya_order_items (
 order_id uuid primary key references public.pedidosya_orders(id) on delete restrict, raw_description text not null
);
-- Mapping is not a historical cost snapshot. No automatic changes to orders or recipes.
create table public.pedidosya_product_mappings (
 id uuid primary key default gen_random_uuid(), store text not null, external_name text not null,
 product_id uuid not null references public.products(id) on delete restrict,
 unique(store,external_name), check(length(trim(external_name)) between 1 and 500), check(length(trim(store)) between 1 and 200)
);
create table public.pedidosya_order_revisions (
 id bigint generated always as identity primary key, order_id uuid not null references public.pedidosya_orders(id),
 import_id uuid not null references public.pedidosya_imports(id), previous_row jsonb not null, next_row jsonb not null,
 created_at timestamptz not null default now()
);
create index pedidosya_revisions_order_idx on public.pedidosya_order_revisions(order_id,created_at desc);
create table public.pedidosya_settlements (
 id uuid primary key default gen_random_uuid(), store text not null check(length(trim(store)) between 1 and 200),
 period_start date not null, period_end date not null check(period_end>=period_start),
 reference text not null check(length(trim(reference)) between 1 and 200), received_on date not null, received_amount numeric(14,2) not null check(received_amount>=0),
 notes text, created_at timestamptz not null default now(), created_by uuid not null default auth.uid(), unique(store,reference)
);
do $$ declare t text; begin
 foreach t in array array['pedidosya_imports','pedidosya_orders','pedidosya_order_financials','pedidosya_order_items','pedidosya_product_mappings','pedidosya_order_revisions','pedidosya_settlements'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy admin_only on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))',t);
 end loop;
end $$;
grant insert on public.pedidosya_settlements to authenticated;
grant insert, update on public.pedidosya_product_mappings to authenticated;
-- RPCs need SECURITY DEFINER because private.is_admin() is intentionally not directly accessible to authenticated.
-- All exposed RPCs enforce auth.uid() and the existing admin role, use an empty search_path and explicit execute grants.
create or replace function public.admin_import_pedidosya(p_filename text,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare batch uuid; r jsonb; old public.pedidosya_orders%rowtype; oid uuid; ni int:=0; nu int:=0; ns int:=0; n int;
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
create or replace function public.admin_link_pedidosya(p_id uuid,p_code text)
returns void language plpgsql security definer set search_path='' as $$
declare oid uuid;
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) then raise exception 'Acceso denegado' using errcode='42501'; end if;
 if trim(coalesce(p_code,''))='' then raise exception 'Ingresá el código de la venta manual'; end if;
 select id into oid from public.orders where order_code=trim(p_code) and source='pedidosya' and status='entregado';
 if oid is null then raise exception 'No se encontró una venta manual de PedidosYa entregada con ese código'; end if;
 update public.pedidosya_orders set internal_order_id=oid where id=p_id and status='delivered' and (internal_order_id is null or internal_order_id=oid);
 if not found then raise exception 'El pedido no está entregado o ya tiene otra venta vinculada'; end if;
end $$;
create or replace function public.admin_pedidosya_report(p_from date,p_to date,p_search text,p_status text,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) then raise exception 'Acceso denegado' using errcode='42501'; end if;
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>366 or p_page<1 or p_page>100000 then raise exception 'Período o página inválidos'; end if;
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
 and (coalesce(p_search,'')='' or strpos(lower(o.external_id||' '||o.store||' '||coalesce(i.raw_description,'')),lower(p_search))>0)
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
 ), page_rows as (select * from filtered order by ordered_on desc,id desc limit 20 offset ((p_page-1)*20))
 select jsonb_build_object('stats',(select to_jsonb(stats) from stats),'rows',coalesce((select jsonb_agg(to_jsonb(page_rows) order by ordered_on desc,id desc) from page_rows),'[]'::jsonb)) into result;
 return result;
end $$;
revoke execute on function public.admin_import_pedidosya(text,jsonb),public.admin_link_pedidosya(uuid,text),public.admin_pedidosya_report(date,date,text,text,integer) from public,anon;
grant execute on function public.admin_import_pedidosya(text,jsonb),public.admin_link_pedidosya(uuid,text),public.admin_pedidosya_report(date,date,text,text,integer) to authenticated;

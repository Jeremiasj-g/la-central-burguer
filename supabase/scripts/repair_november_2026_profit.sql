-- Authorized one-time incident repair. Run only in central-burguer production after reviewing the preview.
-- The incident was Nov 15 2026 21:17–21:20 ART; restoration Dec 13 00:42 ART.
-- Audit proves original ingredient quantities. Component quantities use the unchanged rows
-- predating the sales (component audit was not available then). Ingredient cost history
-- must agree with the ingredient audit as of each order-item timestamp.
begin;
lock table public.order_items in share row exclusive mode;
create temp table incident_profit_preview on commit drop as
with recursive
original as (
 select (old_data->>'product_id')::uuid product_id,(old_data->>'ingredient_id')::uuid ingredient_id,
 (old_data->>'quantity')::numeric quantity,old_data->>'unit' unit,id audit_id
 from public.audit_logs where table_name='product_ingredients' and action='delete'
 and created_at >= '2026-11-16 00:17:00+00' and created_at < '2026-11-16 00:20:00+00'
 and (old_data->>'quantity')::numeric>0
),
affected as (select distinct product_id from original),
scope as (
 select product_id from affected
 union select distinct rc.product_id from public.product_recipe_components rc join affected a on a.product_id=rc.component_product_id
),
candidates as (
 select oi.id,oi.product_id,oi.product_name,oi.quantity,oi.total,oi.unit_price,oi.created_at,o.status,o.created_at order_time
 from public.order_items oi join public.orders o on o.id=oi.order_id join scope s on s.product_id=oi.product_id
 where oi.created_at >= '2026-11-16 00:20:00+00' and oi.created_at < '2026-12-13 03:42:43.757149+00'
 and o.status<>'cancelado' and oi.cost_snapshot_status='missing' and oi.unit_cost_snapshot is null and oi.total_cost_snapshot is null
),
nodes as (
 select c.id line_id,c.product_id,c.created_at,1::numeric multiplier,array[c.product_id] path from candidates c
 union all
 select n.line_id,rc.component_product_id,n.created_at,n.multiplier*rc.quantity,n.path||rc.component_product_id
 from nodes n join public.product_recipe_components rc on rc.product_id=n.product_id
 where rc.created_at<=n.created_at and rc.updated_at<=n.created_at and not rc.component_product_id=any(n.path) and cardinality(n.path)<20
),
recipe_rows as (
 select n.line_id,n.path,n.product_id,n.created_at,n.multiplier,o.ingredient_id,o.quantity,o.unit,o.audit_id
 from nodes n join original o on o.product_id=n.product_id
 union all
 select n.line_id,n.path,n.product_id,n.created_at,n.multiplier,(x.new_data->>'ingredient_id')::uuid,(x.new_data->>'quantity')::numeric,x.new_data->>'unit',x.id
 from nodes n cross join lateral (
 select distinct on(a.record_id) a.id,a.action,a.new_data from public.audit_logs a
 where a.table_name='product_ingredients' and coalesce(a.new_data,a.old_data)->>'product_id'=n.product_id::text and a.created_at<=n.created_at
 order by a.record_id,a.created_at desc,a.id desc
 ) x where x.action<>'delete' and not exists(select 1 from affected a where a.product_id=n.product_id)
),
priced as (
 select r.*,h.id history_id,h.new_unit_cost cost,h.unit::text base_unit,a.id cost_audit_id,
 case when r.unit=h.unit::text then 1 when h.unit::text='kg' and r.unit='gr' then 0.001 when h.unit::text='gr' and r.unit='kg' then 1000 when h.unit::text='litro' and r.unit='ml' then 0.001 when h.unit::text='ml' and r.unit='litro' then 1000 else null end factor,
 (a.new_data->>'unit_cost')::numeric audit_cost,a.new_data->>'unit' audit_unit
 from recipe_rows r left join lateral (select * from public.ingredient_cost_history h where h.ingredient_id=r.ingredient_id and h.recorded_at<=r.created_at order by h.recorded_at desc,h.id desc limit 1) h on true
 left join lateral (select id,new_data,action from public.audit_logs a where a.table_name='ingredients' and a.record_id=r.ingredient_id::text and a.created_at<=r.created_at order by a.created_at desc,a.id desc limit 1) a on true
),
node_costs as (
 select n.line_id,n.path,n.product_id,n.multiplier,count(p.ingredient_id) ingredient_count,
 count(p.ingredient_id) filter(where p.quantity>0 and p.cost>0 and p.factor is not null and p.cost=p.audit_cost and p.base_unit=p.audit_unit) valid_count,
 round(coalesce(sum(p.quantity*p.factor*p.cost),0),4) direct_cost,
 (select count(*) from public.product_recipe_components rc where rc.product_id=n.product_id) components,
 (select count(*) from public.product_recipe_components rc where rc.product_id=n.product_id and rc.created_at<=n.created_at and rc.updated_at<=n.created_at and not rc.component_product_id=any(n.path) and cardinality(n.path)<20) verified_components
 from nodes n left join priced p on p.line_id=n.line_id and p.path=n.path group by n.line_id,n.path,n.product_id,n.multiplier,n.created_at
),
calculated as (
 select line_id,round(sum(direct_cost*multiplier),4) unit_cost,
 bool_and(ingredient_count=valid_count and components=verified_components and ingredient_count+components>0) verified
 from node_costs group by line_id
),
preview as (
 select c.*,k.unit_cost,round(k.unit_cost*c.quantity,4) total_cost,k.verified
 from candidates c left join calculated k on k.line_id=c.id
)

select * from preview;
do $repair$
declare n integer; updated integer;
begin
 select count(*) into n from incident_profit_preview;
 if n=0 then
   if (select count(*) from public.order_items where cost_snapshot_source='backfill_historical_audit' and created_at>='2026-11-16 00:20+00' and created_at<'2026-12-13 03:42:43.757149+00')=18 then return; end if;
   raise exception 'No candidates; cannot establish the expected repaired set.';
 end if;
 if n<>18 or (select sum(quantity) from incident_profit_preview)<>20 or (select sum(total) from incident_profit_preview)<>304500
 or (select sum(total_cost) from incident_profit_preview)<>222306.8743
 or exists(select 1 from incident_profit_preview where verified is distinct from true or unit_cost is null or unit_cost<=0)
 then raise exception 'Preview differs from reviewed scope or contains unresolved costs; abort.'; end if;
 if (select count(*) from public.audit_logs where table_name='product_ingredients' and action='delete' and created_at>='2026-11-16 00:17+00' and created_at<'2026-11-16 00:20+00' and (old_data->>'quantity')::numeric>0)<>64 then raise exception 'Original recipe evidence changed';end if;
 create temp table incident_profit_before on commit drop as
 select oi.id,to_jsonb(oi)-array['unit_cost_snapshot','total_cost_snapshot','cost_snapshot_status','cost_snapshot_source','cost_snapshot_at'] unchanged
 from public.order_items oi join incident_profit_preview p on p.id=oi.id;
 update public.order_items oi set unit_cost_snapshot=p.unit_cost,total_cost_snapshot=p.total_cost,
 cost_snapshot_status='complete',cost_snapshot_source='backfill_historical_audit',cost_snapshot_at=clock_timestamp()
 from incident_profit_preview p where oi.id=p.id and oi.cost_snapshot_status='missing'
 and oi.unit_cost_snapshot is null and oi.total_cost_snapshot is null
 and exists(select 1 from public.orders o where o.id=oi.order_id and o.status<>'cancelado');
 get diagnostics updated=row_count;
 if updated<>n then raise exception 'Concurrent change; abort.';end if;
 if exists(select 1 from public.order_items oi join incident_profit_before b on b.id=oi.id where (to_jsonb(oi)-array['unit_cost_snapshot','total_cost_snapshot','cost_snapshot_status','cost_snapshot_source','cost_snapshot_at']) is distinct from b.unchanged) then raise exception 'Non-cost data changed; abort.';end if;
 if exists(select 1 from public.order_items oi join incident_profit_preview p on p.id=oi.id where oi.unit_cost_snapshot is distinct from p.unit_cost or oi.total_cost_snapshot is distinct from p.total_cost or oi.cost_snapshot_status is distinct from 'complete' or oi.cost_snapshot_source is distinct from 'backfill_historical_audit') then raise exception 'Snapshot verification failed';end if;
end $repair$;
commit;
select count(*) lines,sum(quantity) units,sum(total) revenue,sum(total_cost_snapshot) cost,round(sum(total-total_cost_snapshot),2) gross_margin
from public.order_items where cost_snapshot_source='backfill_historical_audit' and created_at>='2026-11-16 00:20+00' and created_at<'2026-12-13 03:42:43.757149+00';

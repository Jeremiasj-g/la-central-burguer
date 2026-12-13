-- Corrientes phone identity: only complete local numbers with known prefixes.
-- Existing identities and historical orders remain physically unchanged.
create or replace function private.customer_phone_key(value text)
returns text language sql immutable strict set search_path='' as $$
 select case when digits ~ '^(00549|0054|549|54|0)?379[45][0-9]{6}$'
 then right(digits,10) else digits end
 from (select regexp_replace(value,'[^0-9]','','g') digits)s
$$;
revoke all on function private.customer_phone_key(text) from public,anon,authenticated;

create or replace view private.customer_phone_groups as
select id,phone_key,first_value(id) over(partition by phone_key order by (normalized_phone=phone_key) desc,created_at,id) representative_id,
 count(*) over(partition by phone_key) group_size
from (select c.id,c.normalized_phone,c.created_at,private.customer_phone_key(c.normalized_phone) phone_key from public.customers c)s;
revoke all on private.customer_phone_groups from public,anon,authenticated;

-- BEFORE INSERT runs before unique-conflict arbitration, so all existing
-- upsert paths reuse the representative's existing unique key.
create or replace function private.normalize_customer_identity()
returns trigger language plpgsql security definer set search_path='' as $$
declare phone_key text; old_key text; existing_key text; siblings bigint;
begin
 phone_key:=private.customer_phone_key(new.phone);
 if phone_key is null or length(phone_key)<6 then
  raise exception 'El teléfono comercial debe tener al menos seis dígitos' using errcode='22023';
 end if;
 if tg_op='UPDATE' then
  old_key:=private.customer_phone_key(old.normalized_phone);
  if old_key=phone_key then
   new.normalized_phone:=old.normalized_phone;
   return new;
  end if;
  -- Lock both identities in a consistent order when a number changes.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-phone:'||least(old_key,phone_key),0));
  if old_key<>phone_key then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-phone:'||greatest(old_key,phone_key),0));
  end if;
  select count(*) into siblings from public.customers c where private.customer_phone_key(c.normalized_phone)=old_key;
  if siblings>1 then raise exception 'Este cliente agrupa varios registros históricos. No se puede cambiar su número sin revisar la agrupación.' using errcode='22023';end if;
  if exists(select 1 from public.customers c where c.id<>old.id and private.customer_phone_key(c.normalized_phone)=phone_key) then
   raise exception 'Ya existe un cliente con ese teléfono.' using errcode='23505';
  end if;
  new.normalized_phone:=phone_key;
 else
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-phone:'||phone_key,0));
  select c.normalized_phone into existing_key from public.customers c
   where private.customer_phone_key(c.normalized_phone)=phone_key
   order by (c.normalized_phone=phone_key) desc,c.created_at,c.id limit 1;
  new.normalized_phone:=coalesce(existing_key,phone_key);
 end if;
 return new;
end $$;
revoke all on function private.normalize_customer_identity() from public,anon,authenticated;
create trigger customers_normalize_phone_identity before insert or update of phone,normalized_phone on public.customers
 for each row execute function private.normalize_customer_identity();

-- Existing grouped identities cannot be removed via a single-row deletion.
create or replace function public.admin_delete_customer_without_orders(target_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'No autorizado' using errcode='42501';end if;
 if exists(select 1 from private.customer_phone_groups g where g.id=target_id and g.group_size>1) then raise exception 'Este cliente agrupa registros históricos y no puede eliminarse individualmente.' using errcode='22023';end if;
 if exists(select 1 from public.orders where customer_id=target_id) then raise exception 'Este cliente tiene pedidos históricos y no puede eliminarse';end if;
 delete from public.customers where id=target_id;
 if not found then raise exception 'Cliente inexistente';end if;
end $$;
revoke execute on function public.admin_delete_customer_without_orders(uuid) from public,anon;
grant execute on function public.admin_delete_customer_without_orders(uuid) to authenticated;

-- Administrative CRM, read only. Account ownership and commercial identity remain distinct.
create or replace function public.admin_customer_directory_page(p_kind text,p_search text default '',p_activity text default 'all',p_sort text default 'createdAt',p_desc boolean default true,p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare answer jsonb; needle text:=lower(public.unaccent(btrim(coalesce(p_search,''))));
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'No autorizado' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('registered','commercial') or p_activity is null or p_activity not in ('all','none','one','repeat') or p_sort is null or p_sort not in ('name','email','phone','address','orders','createdAt','amount','lastOrder') or p_desc is null or p_page is null or p_page not between 1 and 100000 or length(needle)>200 then raise exception 'Filtros inválidos' using errcode='22023';end if;
 with directory as (
 select a.user_id id,a.full_name name,u.email::text email,a.phone,a.address,a.created_at,
 s.orders,s.purchases,s.amount,s.last_order,1::bigint group_size
 from public.customer_accounts a join auth.users u on u.id=a.user_id
 cross join lateral (select count(*) orders,count(*) filter(where o.status not in ('cancelado','pendiente')) purchases,coalesce(sum(o.total) filter(where o.status not in ('cancelado','pendiente')),0) amount,max(o.created_at) filter(where o.status not in ('cancelado','pendiente')) last_order from public.customer_order_links l join public.orders o on o.id=l.order_id where l.user_id=a.user_id)s
 where p_kind='registered'
 union all
 select c.id,c.full_name,c.email,case when g.phone_key ~ '^379[45][0-9]{6}$' then g.phone_key else c.phone end,c.default_address,c.created_at,s.orders,s.purchases,s.amount,s.last_order,g.group_size
 from public.customers c join private.customer_phone_groups g on g.id=c.id and g.id=g.representative_id cross join lateral (select count(*) orders,count(*) filter(where o.status not in ('cancelado','pendiente')) purchases,coalesce(sum(o.total) filter(where o.status not in ('cancelado','pendiente')),0) amount,max(o.created_at) filter(where o.status not in ('cancelado','pendiente')) last_order from public.orders o join private.customer_phone_groups member on member.id=o.customer_id where member.representative_id=c.id)s
 where p_kind='commercial'
 ), filtered as (
 select * from directory d where (needle='' or strpos(lower(public.unaccent(concat_ws(' ',d.name,d.email,d.phone,d.address))),needle)>0 or (p_kind='commercial' and exists(select 1 from private.customer_phone_groups g join public.customers c on c.id=g.id where g.representative_id=d.id and (strpos(lower(public.unaccent(concat_ws(' ',c.full_name,c.email,c.phone,c.default_address))),needle)>0 or (needle ~ '^[+()0-9 .-]+$' and length(private.customer_phone_key(needle))>=6 and strpos(g.phone_key,private.customer_phone_key(needle))>0)))))
 and (p_activity='all' or p_activity='none' and purchases=0 or p_activity='one' and purchases=1 or p_activity='repeat' and purchases>=2)
 ), ranked as (
 select f.*,row_number() over(order by
 case when p_sort='name' and not p_desc then lower(public.unaccent(name)) end asc nulls last,case when p_sort='name' and p_desc then lower(public.unaccent(name)) end desc nulls last,
 case when p_sort='email' and not p_desc then nullif(lower(email),'') end asc nulls last,case when p_sort='email' and p_desc then nullif(lower(email),'') end desc nulls last,
 case when p_sort='phone' and not p_desc then nullif(phone,'') end asc nulls last,case when p_sort='phone' and p_desc then nullif(phone,'') end desc nulls last,
 case when p_sort='address' and not p_desc then nullif(lower(public.unaccent(address)),'') end asc nulls last,case when p_sort='address' and p_desc then nullif(lower(public.unaccent(address)),'') end desc nulls last,
 case when p_sort='orders' and not p_desc then orders end asc,case when p_sort='orders' and p_desc then orders end desc,
 case when p_sort='amount' and not p_desc then amount end asc,case when p_sort='amount' and p_desc then amount end desc,
 case when p_sort='lastOrder' and not p_desc then last_order end asc nulls last,case when p_sort='lastOrder' and p_desc then last_order end desc nulls last,
 case when p_sort='createdAt' and not p_desc then created_at end asc,case when p_sort='createdAt' and p_desc then created_at end desc,
 created_at desc,id asc) pos from filtered f
 ), counts as (select count(*) n from ranked), bounded as (select least(p_page,greatest(1,ceil(n/10.0)::int)) page,n from counts)
 select jsonb_build_object('total',b.n,'page',b.page,'registered',(select count(*) from public.customer_accounts),'commercial',(select count(*) from private.customer_phone_groups where id=representative_id),'rows',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'email',r.email,'phone',r.phone,'address',r.address,'createdAt',r.created_at,'orders',r.orders,'purchases',r.purchases,'amount',r.amount,'lastOrder',r.last_order,'groupSize',r.group_size) order by r.pos) from ranked r where r.pos between (b.page-1)*10+1 and b.page*10),'[]'::jsonb)) into answer from bounded b;
 return answer;
end $$;
revoke execute on function public.admin_customer_directory_page(text,text,text,text,boolean,integer) from public,anon;
grant execute on function public.admin_customer_directory_page(text,text,text,text,boolean,integer) to authenticated;

create or replace function public.admin_customer_crm(p_kind text,p_id uuid,p_status text default 'all',p_order_page integer default 1,p_order_sort text default 'date',p_order_desc boolean default true,p_product_page integer default 1,p_product_sort text default 'units',p_product_desc boolean default true)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare answer jsonb;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'No autorizado' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('registered','commercial') or p_id is null or p_status is null or p_status not in ('all','valid','cancelado','pendiente') or p_order_sort is null or p_order_sort not in ('date','code','total','status') or p_product_sort is null or p_product_sort not in ('name','units','amount','orders') or p_order_desc is null or p_product_desc is null or p_order_page is null or p_order_page not between 1 and 100000 or p_product_page is null or p_product_page not between 1 and 100000 then raise exception 'Filtros inválidos' using errcode='22023';end if;
 if (p_kind='registered' and not exists(select 1 from public.customer_accounts where user_id=p_id)) or (p_kind='commercial' and not exists(select 1 from public.customers where id=p_id)) then raise exception 'Cliente inexistente' using errcode='22023';end if;
 with owned as materialized (
 select o.id,o.order_code,o.created_at,o.status,o.total,o.subtotal,o.delivery_cost,o.delivery_method,o.source,coalesce(o.payment_preference,o.payment_method::text) payment
 from public.orders o where (p_kind='commercial' and exists(select 1 from private.customer_phone_groups m join private.customer_phone_groups target on target.representative_id=m.representative_id where target.id=p_id and m.id=o.customer_id)) or (p_kind='registered' and exists(select 1 from public.customer_order_links l where l.user_id=p_id and l.order_id=o.id))
 ), valid as (select * from owned where status not in ('cancelado','pendiente')),
 summary as (select count(*) purchases,coalesce(sum(total),0) amount,coalesce(avg(total),0) average,min(created_at) first_order,max(created_at) last_order from valid),
 products as (
 select coalesce(i.product_id::text,'name:'||i.product_name) key,i.product_name name,sum(i.quantity) units,sum(i.total) amount,count(distinct i.order_id) orders
 from valid v join public.order_items i on i.order_id=v.id group by 1,2
 ), product_ranked as (
 select p.*,row_number() over(order by
 case when p_product_sort='name' and not p_product_desc then lower(public.unaccent(name)) end asc,case when p_product_sort='name' and p_product_desc then lower(public.unaccent(name)) end desc,
 case when p_product_sort='units' and not p_product_desc then units end asc,case when p_product_sort='units' and p_product_desc then units end desc,
 case when p_product_sort='amount' and not p_product_desc then amount end asc,case when p_product_sort='amount' and p_product_desc then amount end desc,
 case when p_product_sort='orders' and not p_product_desc then orders end asc,case when p_product_sort='orders' and p_product_desc then orders end desc,
 name,key) pos from products p
 ), order_ranked as (
 select o.*,row_number() over(order by
 case when p_order_sort='date' and not p_order_desc then created_at end asc,case when p_order_sort='date' and p_order_desc then created_at end desc,
 case when p_order_sort='code' and not p_order_desc then order_code end asc,case when p_order_sort='code' and p_order_desc then order_code end desc,
 case when p_order_sort='total' and not p_order_desc then total end asc,case when p_order_sort='total' and p_order_desc then total end desc,
 case when p_order_sort='status' and not p_order_desc then status::text end asc,case when p_order_sort='status' and p_order_desc then status::text end desc,
 created_at desc,id) pos from owned o where p_status='all' or p_status='valid' and status not in ('cancelado','pendiente') or status::text=p_status
 ), bounds as (
 select (select count(*) from order_ranked) order_count,(select count(*) from product_ranked) product_count
 ), pages as (
 select *,least(p_order_page,greatest(1,ceil(order_count/10.0)::int)) op,least(p_product_page,greatest(1,ceil(product_count/10.0)::int)) pp from bounds
 )
 select jsonb_build_object('summary',jsonb_build_object('purchases',s.purchases,'amount',s.amount,'average',s.average,'firstOrder',s.first_order,'lastOrder',s.last_order,'cancelled',(select count(*) from owned where status='cancelado'),'pending',(select count(*) from owned where status='pendiente'),'units',coalesce((select sum(units) from products),0),'favorite',(select name from products order by units desc,name,key limit 1)),
 'orderTotal',b.order_count,'orderPage',b.op,'productTotal',b.product_count,'productPage',b.pp,
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'code',o.order_code,'createdAt',o.created_at,'status',o.status,'total',o.total,'deliveryCost',o.delivery_cost,'deliveryMethod',o.delivery_method,'source',o.source,'payment',o.payment,'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.product_name,'quantity',i.quantity,'price',i.unit_price,'total',i.total) order by i.created_at,i.id) from public.order_items i where i.order_id=o.id),'[]'::jsonb)) order by o.pos) from order_ranked o where o.pos between (b.op-1)*10+1 and b.op*10),'[]'::jsonb),
 'products',coalesce((select jsonb_agg(to_jsonb(p)-'pos' order by p.pos) from product_ranked p where p.pos between (b.pp-1)*10+1 and b.pp*10),'[]'::jsonb))
 into answer from summary s cross join pages b;
 return answer;
end $$;
revoke execute on function public.admin_customer_crm(text,uuid,text,integer,text,boolean,integer,text,boolean) from public,anon;
grant execute on function public.admin_customer_crm(text,uuid,text,integer,text,boolean,integer,text,boolean) to authenticated;

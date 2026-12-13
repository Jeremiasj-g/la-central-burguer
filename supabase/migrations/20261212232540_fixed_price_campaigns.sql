-- Campaign modality. Existing percentage campaigns keep their original values.
alter table public.category_discount_campaigns add column mode text not null default 'percentage';
alter table public.category_discount_campaigns add column fixed_price numeric(12,2);
alter table public.category_discount_campaigns alter column discount_percent drop not null;
alter table public.category_discount_campaigns add constraint category_discount_campaigns_mode_valid check (
 (mode='percentage' and discount_percent is not null and discount_percent>0 and discount_percent<100 and fixed_price is null)
 or (mode='fixed_price' and discount_percent is null and fixed_price is not null and fixed_price>0 and fixed_price::text not in ('NaN','Infinity','-Infinity') and cardinality(category_ids)=0)
);

-- Single authoritative resolver; RLS still applies. Fixed prices preserve cents.
create or replace function public.effective_product_campaign(target_product_id uuid,target_category_id uuid,base_price numeric)
returns table(campaign_id uuid,campaign_title text,final_price numeric,effective_percent numeric)
language sql stable security invoker set search_path='' as $$
 select c.id,c.title,v.price,
   round((base_price-v.price)*100/nullif(base_price,0),2)
 from public.category_discount_campaigns c
 cross join lateral (select case when c.mode='fixed_price' then c.fixed_price
   else round(base_price*(1-c.discount_percent/100),0) end as price) v
 where c.enabled and c.starts_on<=public.business_local_date() and c.ends_on>=public.business_local_date()
   and (c.product_id=target_product_id or target_product_id=any(c.product_ids) or target_category_id=any(c.category_ids))
   and v.price<base_price
 order by v.price asc,coalesce(c.discount_percent,0) desc,c.created_at asc,c.id asc
 limit 1
$$;
revoke execute on function public.effective_product_campaign(uuid,uuid,numeric) from public;
grant execute on function public.effective_product_campaign(uuid,uuid,numeric) to anon,authenticated,service_role;

create or replace function public.discounted_product_price(target_product_id uuid,target_category_id uuid,base_price numeric)
returns numeric language sql stable set search_path='' as $$
 select coalesce((select final_price from public.effective_product_campaign(target_product_id,target_category_id,base_price)),greatest(coalesce(base_price,0),0))
$$;

-- Preserve compatibility with callers that use the percentage as a promotion flag.
create or replace function public.get_effective_product_discount_percent(target_product_id uuid,target_category_id uuid)
returns numeric language sql stable set search_path='' as $$
 select coalesce((select greatest(o.effective_percent,0.01) from public.products p cross join lateral public.effective_product_campaign(target_product_id,target_category_id,p.current_price) o where p.id=target_product_id),0)
$$;

-- Snapshot on INSERT only. No historic rows are rewritten.
create or replace function public.capture_order_item_category_discount()
returns trigger language plpgsql set search_path='' as $$
declare base_price numeric; product_category uuid; selected_campaign record;
begin
 new.discount_campaign_id:=null;new.discount_campaign_title:=null;new.discount_percent:=null;new.original_unit_price:=null;
 if new.product_id is null or new.category_id is null or new.unit_price is null then return new;end if;
 select p.current_price,p.category_id into base_price,product_category from public.products p where p.id=new.product_id;
 if not found or product_category is distinct from new.category_id or base_price<=new.unit_price then return new;end if;
 select * into selected_campaign from public.effective_product_campaign(new.product_id,new.category_id,base_price);
 if not found or new.unit_price<>selected_campaign.final_price then return new;end if;
 new.discount_campaign_id:=selected_campaign.campaign_id;
 new.discount_campaign_title:=selected_campaign.campaign_title;
 new.discount_percent:=selected_campaign.effective_percent;
 new.original_unit_price:=base_price;new.is_promotion:=true;
 return new;
end;
$$;

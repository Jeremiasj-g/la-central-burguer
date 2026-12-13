-- Use the existing transactional products_audit trigger as the single source of truth.
-- Expose only price changes, not the raw audit payload or other entities.
create or replace function public.admin_product_price_history(
 p_product uuid default null,p_from date default null,p_to date default null,p_before bigint default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) then
  raise exception 'No autorizado.' using errcode='42501';
 end if;
 if p_from is not null and p_to is not null and p_from>p_to then
  raise exception 'La fecha desde no puede ser posterior a la fecha hasta.';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',x.id::text,'productId',x.record_id,'productName',x.product_name,
  'previousPrice',x.previous_price,'newPrice',x.new_price,'recordedAt',x.created_at,
  'actorName',x.actor_name,'kind',x.action
 ) order by x.id desc),'[]'::jsonb) into result
 from (
  select a.id,a.record_id,a.created_at,a.action,coalesce(a.new_data->>'name',a.old_data->>'name','Producto sin nombre') product_name,
   case when a.action='update' then (a.old_data->>'current_price')::numeric end previous_price,
   (a.new_data->>'current_price')::numeric new_price,pr.full_name actor_name
  from public.audit_logs a left join public.profiles pr on pr.id=a.actor_id
  where a.table_name='products' and a.new_data->>'current_price' is not null
    and (a.action='insert' or (a.action='update' and (a.old_data->>'current_price')::numeric is distinct from (a.new_data->>'current_price')::numeric))
    and (p_product is null or a.record_id=p_product::text)
    and (p_from is null or a.created_at>=p_from::timestamp at time zone 'America/Argentina/Cordoba')
    and (p_to is null or a.created_at<(p_to+1)::timestamp at time zone 'America/Argentina/Cordoba')
    and (p_before is null or a.id<p_before)
  order by a.id desc limit 21
 ) x;
 return result;
end $$;
revoke all on function public.admin_product_price_history(uuid,date,date,bigint) from public,anon;
grant execute on function public.admin_product_price_history(uuid,date,date,bigint) to authenticated;

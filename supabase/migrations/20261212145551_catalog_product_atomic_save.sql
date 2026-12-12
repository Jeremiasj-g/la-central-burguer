-- Atomic catalogue save. Preserve retained recipe quantities and units; recipe editing remains separate.
create or replace function public.admin_save_catalog_product(p_id uuid,p_payload jsonb,p_ingredient_ids uuid[] default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_product public.products%rowtype; next_product public.products%rowtype; saved public.products%rowtype; v_price numeric;
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) then raise exception 'No autorizado.' using errcode='42501'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_payload) as k(key) where key not in ('category_id','name','description','image_url','image_path','current_price','active','available','featured','is_promotion')) then raise exception 'Datos de producto inválidos.'; end if;
 if p_id is not null then
  select * into current_product from public.products where id=p_id and deleted_at is null for update;
  if not found then raise exception 'Producto no encontrado.'; end if;
 end if;
 next_product:=jsonb_populate_record(current_product,p_payload);
 if next_product.name is null or length(trim(next_product.name::text))<2 or coalesce(public.slugify(next_product.name::text),'')='' then raise exception 'Ingresá un nombre válido de al menos dos caracteres.'; end if;
 if next_product.category_id is null or not exists(select 1 from public.categories where id=next_product.category_id and deleted_at is null) then raise exception 'Seleccioná una categoría existente.'; end if;
 v_price:=case when p_payload ? 'current_price' then (p_payload->>'current_price')::numeric else next_product.current_price end;
 if v_price is null or v_price::text in ('NaN','Infinity','-Infinity') or v_price<0 or v_price>=10000000000 or v_price<>round(v_price,2) then raise exception 'Ingresá un precio válido, no negativo y con hasta dos decimales.'; end if;
 if p_ingredient_ids is not null then
  if cardinality(p_ingredient_ids)<>(select count(distinct id) from unnest(p_ingredient_ids) as ids(id)) then raise exception 'La lista contiene ingredientes duplicados o inválidos.'; end if;
  if exists(select 1 from unnest(p_ingredient_ids) as ids(id) where not exists(select 1 from public.ingredients i where i.id=ids.id and i.deleted_at is null and (i.active or exists(select 1 from public.product_ingredients pi where pi.product_id=p_id and pi.ingredient_id=i.id)))) then raise exception 'Uno de los ingredientes ya no está disponible.'; end if;
 end if;
 if p_id is null then
  insert into public.products(category_id,name,description,image_url,image_path,current_price,active,available,featured,is_promotion)
  values(next_product.category_id,trim(next_product.name::text),coalesce(next_product.description,''),coalesce(next_product.image_url,'/images/productos/burger-simple.svg'),next_product.image_path,v_price,coalesce(next_product.active,true),coalesce(next_product.available,true),coalesce(next_product.featured,false),coalesce(next_product.is_promotion,false)) returning * into saved;
 else
  update public.products set category_id=next_product.category_id,name=trim(next_product.name::text),description=next_product.description,image_url=next_product.image_url,image_path=next_product.image_path,current_price=v_price,active=next_product.active,available=next_product.available,featured=next_product.featured,is_promotion=next_product.is_promotion where id=p_id returning * into saved;
 end if;
 if p_ingredient_ids is not null then
  delete from public.product_ingredients where product_id=saved.id and not(ingredient_id=any(p_ingredient_ids));
  insert into public.product_ingredients(product_id,ingredient_id,quantity,unit,display_order)
  select saved.id,i.id,null,i.unit,coalesce((select max(pi.display_order)+1 from public.product_ingredients pi where pi.product_id=saved.id),0)+ids.ordinality::int-1
  from unnest(p_ingredient_ids) with ordinality as ids(id,ordinality) join public.ingredients i on i.id=ids.id
  on conflict(product_id,ingredient_id) do nothing;
 end if;
 return to_jsonb(saved)||jsonb_build_object('ingredient_ids',coalesce((select jsonb_agg(pi.ingredient_id order by pi.display_order,pi.id) from public.product_ingredients pi where pi.product_id=saved.id),'[]'::jsonb));
end $$;
revoke execute on function public.admin_save_catalog_product(uuid,jsonb,uuid[]) from public,anon;
grant execute on function public.admin_save_catalog_product(uuid,jsonb,uuid[]) to authenticated;

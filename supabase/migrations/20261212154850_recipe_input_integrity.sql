-- Validate new recipe writes; do not rewrite historic costs or existing incomplete associations.
CREATE OR REPLACE FUNCTION public.sync_product_recipe(target_product_id uuid, ingredient_rows jsonb DEFAULT '[]'::jsonb, component_rows jsonb DEFAULT '[]'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  recipe_row record;
  seen_ids uuid[];
  current_id uuid;
  base_unit public.ingredient_unit;
  selected_unit public.ingredient_unit;
  q numeric;
begin
  if not private.is_admin() then
    raise exception 'No autorizado.' using errcode='42501';
  end if;
  if jsonb_typeof(ingredient_rows) is distinct from 'array'
     or jsonb_typeof(component_rows) is distinct from 'array' then
    raise exception 'La receta no es válida.' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(4573134);
  perform 1 from public.products p
    where p.id=target_product_id and p.deleted_at is null for update;
  if not found then
    raise exception 'Producto no encontrado.' using errcode='P0001';
  end if;

  -- Validaciones previas: sin duplicados, sin autoconsumo y sin ciclos.
  if exists (
    select 1 from (
      select recipe_element->>'ingredientId' as id
      from jsonb_array_elements(ingredient_rows) recipe_element
    ) x
    group by id having count(*)>1
  ) then raise exception 'No repitas un ingrediente en la receta.'; end if;
  if exists (
    select 1 from (
      select recipe_element->>'productId' as id
      from jsonb_array_elements(component_rows) recipe_element
    ) x
    group by id having count(*)>1
  ) then raise exception 'No repitas un producto en la receta.'; end if;

  for recipe_row in select value as data, ordinality as pos
                from jsonb_array_elements(ingredient_rows) with ordinality
  loop
    select i.unit into base_unit from public.ingredients i
     where i.id::text=recipe_row.data->>'ingredientId' and i.deleted_at is null
       and (i.active or exists(select 1 from public.product_ingredients pi where pi.product_id=target_product_id and pi.ingredient_id=i.id))
     for share;
    if not found then raise exception 'Uno de los ingredientes no existe o no está disponible.'; end if;
    selected_unit:=coalesce(nullif(recipe_row.data->>'unit','')::public.ingredient_unit,base_unit);
    if selected_unit<>base_unit and not(selected_unit::text in ('kg','gr') and base_unit::text in ('kg','gr')) and not(selected_unit::text in ('litro','ml') and base_unit::text in ('litro','ml')) then
      raise exception 'La unidad del ingrediente no es compatible con su unidad base.' using errcode='23514';
    end if;
    q:=nullif(recipe_row.data->>'quantity','')::numeric;
    if q is not null and (q::text in ('NaN','Infinity','-Infinity') or q<0 or q>=100000000 or q<>round(q,4)) then
      raise exception 'La cantidad del ingrediente debe ser no negativa, con hasta cuatro decimales.' using errcode='23514';
    end if;
  end loop;

  for recipe_row in select value as data, ordinality as pos
                from jsonb_array_elements(component_rows) with ordinality
  loop
    current_id := (recipe_row.data->>'productId')::uuid;
    if current_id=target_product_id then
      raise exception 'Una receta no puede contenerse a sí misma.';
    end if;
    if not exists (
      select 1 from public.products p where p.id=current_id
        and p.deleted_at is null
    ) then raise exception 'Uno de los productos está eliminado.'; end if;
    q:=nullif(recipe_row.data->>'quantity','')::numeric;
    if q is null or q::text in ('NaN','Infinity','-Infinity') or q<=0 or q>=1000000000 or q<>round(q,3) then
      raise exception 'Indicá una cantidad mayor que cero para los productos, con hasta tres decimales.' using errcode='23514';
    end if;
    -- Un componente no puede depender directa ni indirectamente del padre.
    with recursive dependency(id) as (
      select current_id
      union
      select pc.component_product_id from dependency d
      join public.product_recipe_components pc on pc.product_id=d.id
    )
    select array_agg(id) into seen_ids from dependency;
    if target_product_id=any(seen_ids) then
      raise exception 'La combinación genera una dependencia circular entre productos.';
    end if;
    if private.recipe_cost_unit(current_id) is null then
      raise exception 'Solo podés usar productos con receta y costo completos.';
    end if;
  end loop;

  delete from public.product_ingredients where product_id=target_product_id;
  insert into public.product_ingredients(product_id,ingredient_id,quantity,unit,display_order)
  select target_product_id, i.id,
         case when nullif(recipe_element->>'quantity','') is null or
                   (recipe_element->>'quantity')::numeric<=0 then null
              else (recipe_element->>'quantity')::numeric end,
         coalesce(nullif(recipe_element->>'unit','')::public.ingredient_unit,i.unit),
         (ordinality-1)::integer
  from jsonb_array_elements(ingredient_rows) with ordinality as rows(recipe_element,ordinality)
  join public.ingredients i on i.id::text=recipe_element->>'ingredientId';

  delete from public.product_recipe_components where product_id=target_product_id;
  insert into public.product_recipe_components(product_id,component_product_id,quantity,display_order)
  select target_product_id,(recipe_element->>'productId')::uuid,
         (recipe_element->>'quantity')::numeric,(ordinality-1)::integer
  from jsonb_array_elements(component_rows) with ordinality as rows(recipe_element,ordinality);
end;
$function$;

alter table public.product_ingredients add constraint product_ingredients_finite_quantity check (quantity is null or quantity::text not in ('NaN','Infinity','-Infinity'));
alter table public.product_recipe_components add constraint recipe_components_finite_quantity check (quantity::text not in ('NaN','Infinity','-Infinity'));

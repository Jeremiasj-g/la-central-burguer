-- Keep recipe links and historical ingredient cost snapshots intact.
alter table public.ingredients add constraint ingredients_valid_name check (length(btrim(name::text)) >= 2);
alter table public.ingredients add constraint ingredients_finite_cost check (unit_cost::text not in ('NaN','Infinity','-Infinity'));

create or replace function private.guard_ingredient_recipe_links()
returns trigger language plpgsql security definer set search_path='' as $$
declare old_family text; new_family text;
begin
 if old.deleted_at is null and new.deleted_at is not null
    and exists(select 1 from public.product_ingredients pi where pi.ingredient_id=old.id) then
  raise exception 'El ingrediente está asociado a productos. Quitalo de esos productos o desactivalo.' using errcode='23514';
 end if;
 if old.unit is distinct from new.unit then
  old_family:=case when old.unit::text in ('kg','gr') then 'mass' when old.unit::text in ('litro','ml') then 'volume' else old.unit::text end;
  new_family:=case when new.unit::text in ('kg','gr') then 'mass' when new.unit::text in ('litro','ml') then 'volume' else new.unit::text end;
  if old_family<>new_family and exists(select 1 from public.product_ingredients pi where pi.ingredient_id=old.id) then
   raise exception 'No se puede cambiar a una unidad incompatible mientras el ingrediente esté asociado a recetas.' using errcode='23514';
  end if;
 end if;
 return new;
end;
$$;
revoke execute on function private.guard_ingredient_recipe_links() from public,anon,authenticated;
create trigger ingredients_guard_recipe_links before update of unit,deleted_at on public.ingredients
for each row execute function private.guard_ingredient_recipe_links();

-- Serialize new links with soft deletion; existing recipe synchronization still works.
create or replace function private.guard_recipe_ingredient()
returns trigger language plpgsql security definer set search_path='' as $$
declare archived_at timestamptz;
begin
 select i.deleted_at into archived_at from public.ingredients i where i.id=new.ingredient_id for share;
 if not found or archived_at is not null then
  raise exception 'El ingrediente no existe o fue eliminado.' using errcode='23514';
 end if;
 return new;
end;
$$;
revoke execute on function private.guard_recipe_ingredient() from public,anon,authenticated;
create trigger product_ingredients_guard_ingredient before insert or update of ingredient_id on public.product_ingredients
for each row execute function private.guard_recipe_ingredient();

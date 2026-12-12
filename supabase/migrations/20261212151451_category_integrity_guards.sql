-- Category input constraints and protection against orphaned live products on soft deletion.
-- Existing rows were checked before applying; order follows the existing UI schema (>= 1).
alter table public.categories alter column display_order set default 1;
alter table public.categories add constraint categories_valid_name check (length(btrim(name::text)) >= 2 and public.slugify(name::text) <> '');
alter table public.categories add constraint categories_valid_display_order check (display_order >= 1);

create or replace function private.guard_category_soft_delete()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.deleted_at is null and new.deleted_at is not null
    and exists(select 1 from public.products p where p.category_id=old.id and p.deleted_at is null) then
  raise exception 'La categoría tiene productos asociados. Desactivala o mové sus productos antes de eliminarla.' using errcode='23514';
 end if;
 return new;
end;
$$;
revoke execute on function private.guard_category_soft_delete() from public, anon, authenticated;
create trigger categories_guard_soft_delete before update of deleted_at on public.categories
for each row execute function private.guard_category_soft_delete();

-- A shared row lock serializes product assignment/restoration with category archival.
-- Inactive categories remain valid assignments, as before.
create or replace function private.guard_product_category()
returns trigger language plpgsql security definer set search_path='' as $$
declare archived_at timestamptz;
begin
 if new.deleted_at is not null then return new; end if;
 if tg_op='UPDATE' then
  if old.category_id is not distinct from new.category_id and old.deleted_at is null then return new; end if;
 end if;
 select c.deleted_at into archived_at from public.categories c where c.id=new.category_id for share;
 if not found or archived_at is not null then
  raise exception 'Seleccioná una categoría existente que no esté eliminada.' using errcode='23514';
 end if;
 return new;
end;
$$;
revoke execute on function private.guard_product_category() from public, anon, authenticated;
create trigger products_guard_category before insert or update of category_id,deleted_at on public.products
for each row execute function private.guard_product_category();

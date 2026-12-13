-- Immutable recipe snapshots. JSON is intentional: each version is a complete point-in-time composition.
create table private.recipe_versions (
 id bigint generated always as identity primary key,
 product_id uuid not null references public.products(id) on delete restrict,
 recorded_at timestamptz not null default clock_timestamp(),
 actor_id uuid,
 actor_name text,
 kind text not null check (kind in ('baseline','edit','restore')),
 source_version_id bigint references private.recipe_versions(id),
 transaction_id text not null default pg_current_xact_id()::text,
 composition jsonb not null check (jsonb_typeof(composition)='object'),
 unique(product_id,transaction_id),
 check ((kind='restore')=(source_version_id is not null))
);
alter table private.recipe_versions enable row level security;
revoke all on private.recipe_versions from public,anon,authenticated;
create index recipe_versions_product_latest_idx on private.recipe_versions(product_id,id desc);

create function private.recipe_version_snapshot(p_product uuid)
returns jsonb language sql set search_path='' as $$
 select jsonb_build_object(
 'ingredients',coalesce((select jsonb_agg(jsonb_build_object('ingredientId',i.ingredient_id,'quantity',i.quantity,'unit',i.unit,'displayOrder',row_num-1) order by row_num)
 from (select pi.*,row_number() over(order by display_order,ingredient_id) row_num from public.product_ingredients pi where pi.product_id=p_product) i),'[]'::jsonb),
 'components',coalesce((select jsonb_agg(jsonb_build_object('productId',c.component_product_id,'quantity',c.quantity,'displayOrder',row_num-1) order by row_num)
 from (select pc.*,row_number() over(order by display_order,component_product_id) row_num from public.product_recipe_components pc where pc.product_id=p_product) c),'[]'::jsonb));
$$;
revoke all on function private.recipe_version_snapshot(uuid) from public,anon,authenticated;

create function private.capture_recipe_version(p_product uuid,p_kind text default 'edit',p_source bigint default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare snapshot jsonb; previous private.recipe_versions%rowtype; new_id bigint;
begin
 perform 1 from public.products where id=p_product for update;
 if not found then return null; end if;
 select * into previous from private.recipe_versions where product_id=p_product order by id desc limit 1;
 snapshot:=private.recipe_version_snapshot(p_product);
 if previous.id is not null and previous.composition=snapshot then return previous.id; end if;
 insert into private.recipe_versions(product_id,actor_id,actor_name,kind,source_version_id,composition)
 values(p_product,auth.uid(),(select full_name from public.profiles where id=auth.uid()),p_kind,p_source,snapshot)
 on conflict(product_id,transaction_id) do nothing returning id into new_id;
 return new_id;
end $$;
revoke all on function private.capture_recipe_version(uuid,text,bigint) from public,anon,authenticated;

-- Deferred row triggers read the final composition, not intermediate delete/reinsert states.
create function private.capture_recipe_version_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then perform private.capture_recipe_version(old.product_id);
 else
  perform private.capture_recipe_version(new.product_id);
  if tg_op='UPDATE' and old.product_id<>new.product_id then perform private.capture_recipe_version(old.product_id); end if;
 end if;
 return null;
end $$;
revoke all on function private.capture_recipe_version_trigger() from public,anon,authenticated;
lock table public.product_ingredients,public.product_recipe_components in share row exclusive mode;
insert into private.recipe_versions(product_id,kind,composition)
 select p.id,'baseline',private.recipe_version_snapshot(p.id) from public.products p where p.deleted_at is null;
create constraint trigger recipe_ingredients_version after insert or update or delete on public.product_ingredients
 deferrable initially deferred for each row execute function private.capture_recipe_version_trigger();
create constraint trigger recipe_components_version after insert or update or delete on public.product_recipe_components
 deferrable initially deferred for each row execute function private.capture_recipe_version_trigger();

create function public.admin_recipe_versions(p_product uuid,p_before bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_id bigint; result jsonb;
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) then raise exception 'No autorizado.' using errcode='42501'; end if;
 select max(id) into current_id from private.recipe_versions where product_id=p_product;
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id::text,'recordedAt',v.recorded_at,'actorName',v.actor_name,'kind',v.kind,'sourceVersionId',v.source_version_id::text,
 'ingredients',coalesce((select jsonb_agg(x.value||jsonb_build_object('name',coalesce(i.name::text,'Ingrediente no disponible')) order by x.ordinality) from jsonb_array_elements(v.composition->'ingredients') with ordinality x(value,ordinality) left join public.ingredients i on i.id=(x.value->>'ingredientId')::uuid),'[]'::jsonb),
 'components',coalesce((select jsonb_agg(x.value||jsonb_build_object('name',coalesce(p.name::text,'Producto no disponible')) order by x.ordinality) from jsonb_array_elements(v.composition->'components') with ordinality x(value,ordinality) left join public.products p on p.id=(x.value->>'productId')::uuid),'[]'::jsonb)
 ) order by v.id desc),'[]'::jsonb) into result
 from (select * from private.recipe_versions where product_id=p_product and (p_before is null or id<p_before) order by id desc limit 11) v;
 return jsonb_build_object('currentVersionId',current_id::text,'versions',result);
end $$;
revoke all on function public.admin_recipe_versions(uuid,bigint) from public,anon;
grant execute on function public.admin_recipe_versions(uuid,bigint) to authenticated;

create function public.admin_restore_recipe_version(p_product uuid,p_version bigint,p_expected_current bigint)
returns text language plpgsql security definer set search_path='' as $$
declare latest private.recipe_versions%rowtype; target private.recipe_versions%rowtype; new_id bigint;
begin
 if auth.uid() is null or not coalesce(private.is_admin(),false) then raise exception 'No autorizado.' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(4573134);
 perform 1 from public.products where id=p_product and deleted_at is null for update;
 if not found then raise exception 'Producto no encontrado.'; end if;
 select * into latest from private.recipe_versions where product_id=p_product order by id desc limit 1;
 if latest.id is distinct from p_expected_current or latest.composition is distinct from private.recipe_version_snapshot(p_product) then
  raise exception 'La receta cambió. Volvé a abrir el historial antes de restaurar.'; end if;
 select * into target from private.recipe_versions where id=p_version and product_id=p_product;
 if not found then raise exception 'Versión no encontrada.'; end if;
 if target.composition=latest.composition then raise exception 'La receta ya coincide con esta versión.'; end if;
 perform public.sync_product_recipe(p_product,target.composition->'ingredients',target.composition->'components');
 new_id:=private.capture_recipe_version(p_product,'restore',target.id);
 if new_id is null then raise exception 'No se pudo registrar la restauración.'; end if;
 return new_id::text;
end $$;
revoke all on function public.admin_restore_recipe_version(uuid,bigint,bigint) from public,anon;
grant execute on function public.admin_restore_recipe_version(uuid,bigint,bigint) to authenticated;

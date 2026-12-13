-- Run on a development database only; all fixture changes are rolled back.
begin;
do $test$
declare actor uuid; pid uuid; baseline private.recipe_versions%rowtype; edited private.recipe_versions%rowtype; before_snapshot jsonb; changed jsonb; restored_id bigint; recipe_list jsonb; initial_price numeric;
begin
 select ur.user_id into actor from public.user_roles ur join public.roles r on r.id=ur.role_id join public.profiles p on p.id=ur.user_id where lower(r.code)='admin' and r.active and p.active and p.archived_at is null limit 1;
 select p.id,p.current_price into pid,initial_price from public.products p where p.deleted_at is null and exists(select 1 from public.product_ingredients i where i.product_id=p.id and i.quantity>0) and not exists(select 1 from public.product_recipe_components c where c.product_id=p.id) order by p.id limit 1;
 if actor is null or pid is null then raise exception 'Missing fixture';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 select * into baseline from private.recipe_versions where product_id=pid order by id desc limit 1;
 before_snapshot:=private.recipe_version_snapshot(pid);
 if baseline.composition is distinct from before_snapshot then raise exception 'Baseline mismatch';end if;
 perform public.admin_save_catalog_product(pid,jsonb_build_object('current_price',initial_price+1),null);
 if (select count(*) from private.recipe_versions where product_id=pid)<>1 then raise exception 'Price created recipe version';end if;
 -- Trigger checks the final composition after the transaction's recipe writes.
 begin
  changed:=jsonb_set(before_snapshot,'{ingredients,0,quantity}',to_jsonb(1.2345::numeric));
  perform public.sync_product_recipe(pid,changed->'ingredients',changed->'components');
  set constraints all immediate;
  select * into edited from private.recipe_versions where product_id=pid order by id desc limit 1;
  if edited.id=baseline.id or edited.kind<>'edit' or edited.actor_id is distinct from actor or edited.composition is distinct from private.recipe_version_snapshot(pid) then raise exception 'Version capture failed';end if;
  if (select count(*) from private.recipe_versions where product_id=pid)<>2 then raise exception 'Duplicate versions';end if;
  recipe_list:=public.admin_recipe_versions(pid,null);
  if jsonb_array_length(recipe_list->'versions')<>2 then raise exception 'List failed';end if;
  raise exception using errcode='ZX001',message='rollback test edit';
 exception when sqlstate 'ZX001' then null;
 end;
 -- Simulate a separately committed change, while keeping the test reversible.
 set constraints all deferred;
 changed:=jsonb_set(before_snapshot,'{ingredients,0,quantity}',to_jsonb(1.2345::numeric));
 perform public.sync_product_recipe(pid,changed->'ingredients',changed->'components');
 insert into private.recipe_versions(product_id,kind,composition,transaction_id) values(pid,'edit',private.recipe_version_snapshot(pid),'qa-'||pg_current_xact_id()::text) returning * into edited;
 begin
  perform public.admin_restore_recipe_version(pid,baseline.id,baseline.id);
  raise exception 'Stale restore was accepted';
 exception when raise_exception then if sqlerrm not like 'La receta cambió.%' then raise;end if;end;
 restored_id:=public.admin_restore_recipe_version(pid,baseline.id,edited.id)::bigint;
 set constraints all immediate;
 if private.recipe_version_snapshot(pid) is distinct from before_snapshot then raise exception 'Restoration failed';end if;
 if not exists(select 1 from private.recipe_versions where id=restored_id and kind='restore' and source_version_id=baseline.id and actor_id=actor) then raise exception 'Restore provenance failed';end if;
 if (select current_price from public.products where id=pid)<>initial_price+1 then raise exception 'Restore changed price';end if;
 if (select count(*) from private.recipe_versions where product_id=pid)<>3 then raise exception 'Duplicate restore';end if;
 perform set_config('request.jwt.claim.sub','',true);
 begin
  perform public.admin_recipe_versions(pid,null);
  raise exception 'Anonymous access accepted';
 exception when insufficient_privilege then null;end;
 begin
  perform public.admin_restore_recipe_version(pid,baseline.id,restored_id);
  raise exception 'Anonymous restoration accepted';
 exception when insufficient_privilege then null;end;
end $test$;
rollback;
select 'PASS: baseline, no version on price, capture once, history, stale guard, restore provenance, permissions, rollback' result;

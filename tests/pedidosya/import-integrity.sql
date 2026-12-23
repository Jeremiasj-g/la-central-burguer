-- Run on DEV only. All fixtures (including import history and revisions) are rolled back.
do $$
declare actor uuid; store_name text := 'QA-integrity-'||gen_random_uuid()::text;
 today date := timezone('America/Argentina/Buenos_Aires',now())::date;
 base jsonb; candidate jsonb; result jsonb; checks jsonb := '{}'::jsonb;
 field_name text; path text[]; caught text;
 before_snapshot jsonb; after_snapshot jsonb; baseline jsonb; final_snapshot jsonb;
begin
 select jsonb_build_array(count(*),sum((source_row->>'platform_income')::numeric)) into baseline from public.pedidosya_orders;
 select ur.user_id into actor from public.user_roles ur join public.roles r on r.id=ur.role_id
 join public.profiles p on p.id=ur.user_id where r.code='admin' and r.active and p.active limit 1;
 if actor is null then raise exception 'No active DEV admin for test'; end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 base:=jsonb_build_object('store',store_name,'external_id','A','ordered_on',today-1,
  'status','delivered','status_label','Entregado','gross',1000,'store_discount',100,'advertising',0,
  'taxes',50,'commission',50,'online_fee',0,'operational_fee',0,'other_fee',0,'payout',800,
  'cash',0,'debt',0,'platform_income',800,'platform_details',jsonb_build_object('store_id',store_name,
  'ordered_at',(today-1)::text||'T12:00:00','additional_tax',25,'wait_fee',0,
  'minimum_fee',0,'refunds',0,'customer_charges',0,'platform_discount',0,'platform_coupon',0,
  'store_voucher',0,'store_discount_only',100,'marketing_total',0,'avoidable_cancel_fee',0,
  'marketing_cost',0,'total_discount',100,'total_coupon',0));
 begin
  result:=public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(base));
  if result->>'inserted'<>'1' then raise exception 'Initial insert failed: %',result; end if;
  result:=public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(base));
  if result->>'skipped'<>'1' then raise exception 'Identical import failed: %',result; end if;
  select jsonb_build_array(
   (select jsonb_agg(to_jsonb(o)) from public.pedidosya_orders o where store=store_name),
   (select jsonb_agg(to_jsonb(f)) from public.pedidosya_order_financials f join public.pedidosya_orders o on o.id=f.order_id where o.store=store_name),
   (select count(*) from public.pedidosya_imports where filename='QA-integrity.xlsx'),
   (select count(*) from public.pedidosya_order_revisions r join public.pedidosya_orders o on o.id=r.order_id where o.store=store_name)
  ) into before_snapshot;
  -- Each missing amount must reject even when a new valid row preceded it.
  foreach field_name in array array['platform_income','gross','store_discount','advertising','taxes','commission','online_fee','operational_fee','other_fee','payout','cash','debt','platform_details.additional_tax','platform_details.wait_fee','platform_details.minimum_fee','platform_details.refunds','platform_details.customer_charges','platform_details.platform_discount','platform_details.platform_coupon','platform_details.store_voucher','platform_details.store_discount_only','platform_details.marketing_total','platform_details.avoidable_cancel_fee','platform_details.marketing_cost','platform_details.total_discount','platform_details.total_coupon'] loop
   path:=string_to_array(field_name,'.');
   candidate:=jsonb_set(base,path,'null'::jsonb);
   caught:=null;
   begin
    perform public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(base||jsonb_build_object('external_id','B'),candidate));
   exception when others then caught:=sqlerrm; end;
   if caught is null or caught not like '%un importe ya registrado%' then raise exception 'Expected protected field %; received %',field_name,caught; end if;
  end loop;
  checks:=checks||jsonb_build_object('financial_fields_protected',26);
  candidate:=base||jsonb_build_object('platform_income','');
  caught:=null;
  begin
   perform public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(candidate));
  exception when others then caught:=sqlerrm; end;
  if caught is null or caught not like '%un importe ya registrado%' then raise exception 'Empty string not blocked'; end if;
  -- Future order and each official timestamp field, including direct RPC access.
  foreach field_name in array array['ordered_on','platform_details.ordered_at','platform_details.accepted_at','platform_details.ready_at','platform_details.picked_at','platform_details.delivered_at','platform_details.cancelled_at','platform_details.courier_near_at'] loop
   path:=string_to_array(field_name,'.');
   candidate:=jsonb_set(base,path,to_jsonb((today+1)::text||case when field_name='ordered_on' then '' else 'T00:00:00' end));
   caught:=null;
   begin
    perform public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(base||jsonb_build_object('external_id','B'),candidate));
   exception when others then caught:=sqlerrm; end;
   if caught is null or caught not like '%posterior a hoy%' then raise exception 'Expected future rejection for %; received %',field_name,caught; end if;
  end loop;
  checks:=checks||jsonb_build_object('future_fields_rejected',8);
  select jsonb_build_array(
   (select jsonb_agg(to_jsonb(o)) from public.pedidosya_orders o where store=store_name),
   (select jsonb_agg(to_jsonb(f)) from public.pedidosya_order_financials f join public.pedidosya_orders o on o.id=f.order_id where o.store=store_name),
   (select count(*) from public.pedidosya_imports where filename='QA-integrity.xlsx'),
   (select count(*) from public.pedidosya_order_revisions r join public.pedidosya_orders o on o.id=r.order_id where o.store=store_name)
  ) into after_snapshot;
  if before_snapshot is distinct from after_snapshot then raise exception 'Rejected batch left changes'; end if;
  checks:=checks||jsonb_build_object('atomic_rejection',true);
  result:=public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(base||jsonb_build_object('platform_income',0)));
  if result->>'updated'<>'1' then raise exception 'Explicit zero correction failed'; end if;
  result:=public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(base||jsonb_build_object('platform_income',-50)));
  if result->>'updated'<>'1' then raise exception 'Negative correction failed'; end if;
  candidate:=base||jsonb_build_object('external_id','C','ordered_on',today,'platform_income',null);
  result:=public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(candidate));
  if result->>'inserted'<>'1' then raise exception 'New incomplete order failed'; end if;
  result:=public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(candidate||jsonb_build_object('platform_income',100)));
  if result->>'updated'<>'1' then raise exception 'Completing missing income failed'; end if;
  if (select sum((source_row->>'platform_income')::numeric) from public.pedidosya_orders where store=store_name) is distinct from 50::numeric then raise exception 'Incorrect cumulative income'; end if;
  checks:=checks||jsonb_build_object('identical_skips',true,'zero_and_negative_corrections',true,'today_and_prior_accepted',true,'new_missing_then_completed',true,'net_correct',true);
  raise exception using errcode='PZ001',message='Rollback QA fixtures';
 exception when sqlstate 'PZ001' then null; end;
 perform set_config('request.jwt.claim.sub','',true);
 caught:=null;
 begin
  perform public.admin_import_pedidosya('QA-integrity.xlsx',jsonb_build_array(base));
 exception when insufficient_privilege then caught:=sqlerrm; end;
 if caught is distinct from 'Acceso denegado' then raise exception 'Unauthenticated call was not denied'; end if;
 checks:=checks||jsonb_build_object('unauthenticated_denied',true,'empty_amount_rejected',true);
 select jsonb_build_array(count(*),sum((source_row->>'platform_income')::numeric)) into final_snapshot from public.pedidosya_orders;
 if baseline is distinct from final_snapshot then raise exception 'Fixtures were not rolled back'; end if;
 perform set_config('app.qa_pedidosya_result',(checks||jsonb_build_object('fixtures_rolled_back',true,'original_orders_and_net',baseline))::text,true);
end $$;
select current_setting('app.qa_pedidosya_result')::jsonb as result;

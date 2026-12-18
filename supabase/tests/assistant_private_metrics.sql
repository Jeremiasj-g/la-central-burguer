-- DEV regression; only compares aggregates in PostgreSQL. No actual values returned.
begin;
do $$
declare
  admin_id uuid;
  non_admin_id uuid;
  from_day date:=(now() at time zone 'America/Argentina/Buenos_Aires')::date-29;
  to_day date:=(now() at time zone 'America/Argentina/Buenos_Aires')::date;
  from_ts timestamptz;
  to_ts timestamptz;
  report jsonb;
  expected jsonb;
  metric_name text;
begin
  select p.id into admin_id from public.profiles p where p.active and p.archived_at is null and exists(
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and r.code='admin' and r.active) limit 1;
  select p.id into non_admin_id from public.profiles p where p.active and p.archived_at is null and not exists(
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and r.code='admin' and r.active) limit 1;
  if admin_id is null then raise exception 'Falta admin QA'; end if;
  if has_function_privilege('anon','public.assistant_private_metrics(text,date,date,text,integer)','execute')
    or has_function_privilege('service_role','public.assistant_private_metrics(text,date,date,text,integer)','execute') then raise exception 'Permisos excesivos'; end if;
  perform set_config('request.jwt.claim.sub',coalesce(non_admin_id,gen_random_uuid())::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',current_setting('request.jwt.claim.sub'),'role','authenticated')::text,true);
  set local role authenticated;
  begin
    perform public.assistant_private_metrics('summary',from_day,to_day,null,null);
    raise exception 'No administrador autorizado';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',admin_id,'role','authenticated')::text,true);
  set local role authenticated;
  from_ts:=from_day::timestamp at time zone 'America/Argentina/Buenos_Aires';
  to_ts:=(to_day+1)::timestamp at time zone 'America/Argentina/Buenos_Aires';
  report:=public.assistant_private_metrics('summary',from_day,to_day,null,null);
  select jsonb_build_object('grossAmountArs',coalesce(sum(total) filter(where status<>'cancelado'),0),
    'validOrders',count(*) filter(where status<>'cancelado'),'cancelledOrders',count(*) filter(where status='cancelado'),
    'linkedCustomers',count(distinct customer_id) filter(where status<>'cancelado'),
    'unlinkedOrders',count(*) filter(where status<>'cancelado' and customer_id is null))
  into expected from public.orders where created_at>=from_ts and created_at<to_ts;
  if not report @> expected or report->>'classification'<>'private' then raise exception 'Resumen no coincide'; end if;
  foreach metric_name in array array['amount','orders'] loop
    report:=public.assistant_private_metrics('ranking',from_day,to_day,metric_name,10);
    select coalesce(jsonb_agg(jsonb_build_object('customer',name,'amountArs',amount,'orderCount',orders)
      order by case when metric_name='amount' then amount else orders end desc,customer_id),'[]'::jsonb)
    into expected from (
      select o.customer_id,left(coalesce(nullif(btrim(c.full_name),''),'Cliente sin nombre'),300) name,
      sum(o.total) amount,count(*) orders from public.orders o join public.customers c on c.id=o.customer_id
      where o.created_at>=from_ts and o.created_at<to_ts and o.status<>'cancelado' group by o.customer_id,c.full_name
      order by case when metric_name='amount' then sum(o.total) else count(*) end desc,o.customer_id limit 10
    ) r;
    if report->'rows' is distinct from expected then raise exception 'Ranking no coincide'; end if;
  end loop;
  begin
    perform public.assistant_private_metrics('ranking',from_day,to_day,'amount',21);
    raise exception 'Límite inválido aceptado';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.assistant_private_metrics('summary',from_day,to_day+1,null,null);
    raise exception 'Fecha futura aceptada';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.assistant_private_metrics('summary',to_day,from_day,null,null);
    raise exception 'Período invertido aceptado';
  exception when invalid_parameter_value then null; end;
  report:=public.assistant_private_metrics('summary',date '1900-01-01',date '1900-01-01',null,null);
  if report->>'grossAmountArs'<>'0' or report->>'validOrders'<>'0' then raise exception 'Vacío no válido'; end if;
  reset role;
end $$;
select 'assistant_private_metrics: OK' as result;
rollback;

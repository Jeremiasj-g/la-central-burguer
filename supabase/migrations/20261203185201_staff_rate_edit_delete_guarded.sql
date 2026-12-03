-- Guard all historical uses, including inherited/general rates and previously corrected attendance.
create or replace function private.staff_rate_has_history(scope_uuid uuid, from_day date, until_day date, rate_uuid uuid, special_uuid uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.staff_attendance a
    where (rate_uuid is not null and a.rate_id=rate_uuid)
       or (special_uuid is not null and a.special_rate_id=special_uuid)
       or ((scope_uuid is null or a.employee_id=scope_uuid)
           and a.work_date>=from_day and (until_day is null or a.work_date<until_day)
           and (a.approval_status='approved' or exists(select 1 from public.staff_attendance_corrections c where c.attendance_id=a.id)
                or exists(select 1 from public.staff_payroll_lines l where l.attendance_id=a.id)))
  );
$$;
revoke all on function private.staff_rate_has_history(uuid,date,date,uuid,uuid) from public, anon, authenticated;

create or replace function public.admin_staff_change_daily_rate(rate_uuid uuid, remove_rate boolean, valid_from date default null, day_values numeric[] default null, use_general boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.staff_pay_rates%rowtype; old_until date; new_until date;
begin
  if not coalesce(private.is_admin(),false) then raise exception 'No autorizado' using errcode='42501'; end if;
  if remove_rate is null then raise exception 'Operación inválida'; end if;
  -- Exclude concurrent approval (SELECT FOR UPDATE) before reading the tariff.
  lock table public.staff_attendance in exclusive mode;
  lock table public.staff_pay_rates, public.staff_rate_days in share row exclusive mode;
  select * into r from public.staff_pay_rates where id=rate_uuid for update;
  if not found then raise exception 'La tarifa ya no existe'; end if;
  select min(effective_from) into old_until from public.staff_pay_rates where employee_id is not distinct from r.employee_id and effective_from>r.effective_from;
  if private.staff_rate_has_history(r.employee_id,r.effective_from,old_until,r.id,null) then raise exception 'La tarifa tiene historial protegido. Creá una nueva vigencia para modificarla.'; end if;
  if remove_rate then
    delete from public.staff_rate_days where rate_id=r.id;
    delete from public.staff_pay_rates where id=r.id;
    return r.id;
  end if;
  if valid_from is null or use_general is null or (r.employee_id is null and use_general) then raise exception 'Tarifa inválida'; end if;
  if r.employee_id is not null and not exists(select 1 from public.staff_employees where id=r.employee_id and active) then raise exception 'Seleccioná un empleado activo'; end if;
  if not use_general and (coalesce(cardinality(day_values),0)<>7 or array_ndims(day_values)<>1 or array_lower(day_values,1)<>1 or exists(select 1 from unnest(day_values) v where v is null or v<0 or v>999999999999.99 or v<>round(v,2))) then raise exception 'Ingresá siete tarifas válidas'; end if;
  select min(effective_from) into new_until from public.staff_pay_rates where id<>r.id and employee_id is not distinct from r.employee_id and effective_from>valid_from;
  if private.staff_rate_has_history(r.employee_id,valid_from,new_until,null,null) then raise exception 'La nueva vigencia afectaría asistencias históricas'; end if;
  update public.staff_pay_rates set effective_from=valid_from,weekday_rate=case when use_general then 0 else day_values[1] end,saturday_rate=case when use_general then 0 else day_values[6] end,sunday_rate=case when use_general then 0 else day_values[7] end,inherit_general=use_general where id=r.id;
  delete from public.staff_rate_days where rate_id=r.id;
  if not use_general then insert into public.staff_rate_days(rate_id,iso_day,amount) select r.id,d,day_values[d] from generate_series(1,7) d; end if;
  return r.id;
exception when unique_violation then raise exception 'Ya existe una tarifa para ese alcance y vigencia';
end;
$$;

create or replace function public.admin_staff_change_special_rate(rate_uuid uuid, remove_rate boolean, special_day date default null, special_reason text default null, special_mode text default null, special_value numeric default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.staff_special_rates%rowtype;
begin
  if not coalesce(private.is_admin(),false) then raise exception 'No autorizado' using errcode='42501'; end if;
  if remove_rate is null then raise exception 'Operación inválida'; end if;
  lock table public.staff_attendance in exclusive mode;
  lock table public.staff_special_rates in share row exclusive mode;
  select * into r from public.staff_special_rates where id=rate_uuid for update;
  if not found then raise exception 'La tarifa especial ya no existe'; end if;
  if private.staff_rate_has_history(r.employee_id,r.work_date,r.work_date+1,null,r.id) then raise exception 'La tarifa especial tiene historial protegido'; end if;
  if remove_rate then delete from public.staff_special_rates where id=r.id; return r.id; end if;
  if r.employee_id is not null and not exists(select 1 from public.staff_employees where id=r.employee_id and active) then raise exception 'Seleccioná un empleado activo'; end if;
  if special_day is null or special_mode is null or special_mode not in ('multiplier','percent','fixed') or special_value is null or special_value<0 or special_value>999999999999.99 or special_value<>round(special_value,2) or (special_mode='multiplier' and special_value<=0) or length(trim(coalesce(special_reason,''))) not between 2 and 200 then raise exception 'Fecha especial inválida'; end if;
  if private.staff_rate_has_history(r.employee_id,special_day,special_day+1,null,null) then raise exception 'La fecha elegida tiene historial protegido'; end if;
  update public.staff_special_rates set work_date=special_day,reason=trim(special_reason),mode=special_mode,value=special_value where id=r.id;
  return r.id;
exception when unique_violation then raise exception 'Ya existe una excepción para esa fecha y alcance';
end;
$$;
revoke all on function public.admin_staff_change_daily_rate(uuid,boolean,date,numeric[],boolean) from public,anon;
grant execute on function public.admin_staff_change_daily_rate(uuid,boolean,date,numeric[],boolean) to authenticated;
revoke all on function public.admin_staff_change_special_rate(uuid,boolean,date,text,text,numeric) from public,anon;
grant execute on function public.admin_staff_change_special_rate(uuid,boolean,date,text,text,numeric) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_staff_dashboard(from_day date DEFAULT NULL::date, to_day date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_from date := coalesce(from_day, (date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires'))::date);
  v_to date := coalesce(to_day, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
begin
  if not private.is_admin() then raise exception 'No autorizado'; end if;
  if v_to < v_from or v_to-v_from > 366 then raise exception 'Período inválido'; end if;
  return jsonb_build_object(
    'employees', (select coalesce(jsonb_agg(
      to_jsonb(e) || jsonb_build_object(
        'full_name', coalesce(p.full_name, e.full_name),
        'active', e.active and coalesce(p.active, false) and p.archived_at is null
      ) order by coalesce(p.full_name,e.full_name)), '[]'::jsonb)
      from public.staff_employees e left join public.profiles p on p.id = e.profile_id),
    'rates', (select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('history_locked',private.staff_rate_has_history(r.employee_id,r.effective_from,(select min(n.effective_from) from public.staff_pay_rates n where n.employee_id is not distinct from r.employee_id and n.effective_from>r.effective_from),r.id,null)) order by r.effective_from desc), '[]'::jsonb) from public.staff_pay_rates r),
    'rate_days', (select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from public.staff_rate_days d), 'special_rates', (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('history_locked',private.staff_rate_has_history(s.employee_id,s.work_date,s.work_date+1,null,s.id)) order by s.work_date desc), '[]'::jsonb) from public.staff_special_rates s), 'attendance', (select coalesce(jsonb_agg(to_jsonb(a) order by a.work_date desc), '[]'::jsonb) from public.staff_attendance a where a.work_date between v_from and v_to),
    'payrolls', (select coalesce(jsonb_agg(to_jsonb(p) order by p.posted_at desc), '[]'::jsonb) from public.staff_payrolls p),
    'lines', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from public.staff_payroll_lines l),
    'payments', (select coalesce(jsonb_agg(to_jsonb(m) order by m.paid_on desc), '[]'::jsonb) from public.staff_payments m),
    'allocations', (select coalesce(jsonb_agg(to_jsonb(a)), '[]'::jsonb) from public.staff_advance_allocations a),
    'corrections', (select coalesce(jsonb_agg(to_jsonb(c) order by c.changed_at desc), '[]'::jsonb)
      from (select * from public.staff_attendance_corrections order by changed_at desc limit 100) c)
  );
end $function$
;

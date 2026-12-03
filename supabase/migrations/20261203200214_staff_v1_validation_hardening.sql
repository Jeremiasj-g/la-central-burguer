-- V1 hardening: explicit input guards, bounded calculations and serialized retries.
CREATE OR REPLACE FUNCTION public.admin_staff_add_special_rate(employee_uuid uuid, special_day date, special_reason text, special_mode text, special_value numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
 if not private.is_admin() then raise exception 'No autorizado'; end if;
 if employee_uuid is not null and not exists(select 1 from public.staff_employees where id=employee_uuid and active) then raise exception 'Seleccioná un empleado activo'; end if;
 if special_day is null or special_mode is null or special_mode not in ('multiplier','percent','fixed') or special_value is null or special_value<0 or special_value>999999999999.99 or special_value<>round(special_value,2) or (special_mode='multiplier' and special_value<=0) or length(trim(coalesce(special_reason,''))) not between 2 and 200 then raise exception 'Fecha especial inválida'; end if;
 if (special_mode='multiplier' and special_value>100) or (special_mode='percent' and special_value>9900) then raise exception 'La tarifa especial supera el rango permitido: multiplicador hasta 100 o adicional hasta 9900%%'; end if;
 insert into public.staff_special_rates(employee_id,work_date,reason,mode,value,created_by) values(employee_uuid,special_day,trim(special_reason),special_mode,special_value,auth.uid()) returning id into v_id;
 return v_id;
 exception when unique_violation then raise exception 'Ya existe una excepción para esa fecha y alcance';
end $function$;

CREATE OR REPLACE FUNCTION public.admin_staff_apply_advance(advance_uuid uuid, payroll_uuid uuid, allocation_value numeric, request_uuid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_advance public.staff_payments%rowtype; v_owner uuid; v_left numeric; v_due numeric; v_id uuid; v_existing public.staff_advance_allocations%rowtype;
begin
 if not private.is_admin() then raise exception 'No autorizado'; end if;
 if request_uuid is null then raise exception 'Falta la clave de idempotencia'; end if;
 perform pg_advisory_xact_lock(hashtextextended(request_uuid::text, 6111602));
 select * into v_existing from public.staff_advance_allocations where request_key=request_uuid;
 if found then
  if v_existing.advance_id is distinct from advance_uuid
    or v_existing.payroll_id is distinct from payroll_uuid
    or v_existing.amount is distinct from allocation_value then
    raise exception 'Clave de idempotencia utilizada para otra aplicación';
  end if;
  return v_existing.id;
 end if;
 if allocation_value is null or allocation_value<=0 or allocation_value>999999999999.99 or allocation_value<>round(allocation_value,2) then raise exception 'Importe inválido'; end if;
 select * into v_advance from public.staff_payments where id=advance_uuid for update;
 if not found or v_advance.payment_kind<>'advance' or v_advance.reversed_at is not null then raise exception 'Anticipo inválido'; end if;
 select employee_id into v_owner from public.staff_payrolls where id=payroll_uuid for update;
 if v_owner is distinct from v_advance.employee_id then raise exception 'El anticipo pertenece a otro empleado'; end if;
 select v_advance.amount-coalesce(sum(amount),0) into v_left from public.staff_advance_allocations
 where advance_id=advance_uuid and reversed_at is null;
 select (select coalesce(sum(rate_amount_snapshot),0) from public.staff_payroll_lines where payroll_id=payroll_uuid)
   -(select coalesce(sum(amount),0) from public.staff_payments where payroll_id=payroll_uuid and reversed_at is null)
   -(select coalesce(sum(amount),0) from public.staff_advance_allocations where payroll_id=payroll_uuid and reversed_at is null)
 into v_due;
 if allocation_value>round(least(v_left,v_due),2) then raise exception 'El importe supera el anticipo disponible o el saldo'; end if;
 insert into public.staff_advance_allocations(advance_id,payroll_id,amount,created_by,request_key)
 values(advance_uuid,payroll_uuid,allocation_value,auth.uid(),request_uuid) returning id into v_id;
 return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_staff_approve_attendance(attendance_uuid uuid)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_a public.staff_attendance%rowtype; v_rate public.staff_pay_rates%rowtype; v_special public.staff_special_rates%rowtype; v_amount numeric;
begin
 if not private.is_admin() then raise exception 'No autorizado'; end if;
 select * into v_a from public.staff_attendance where id=attendance_uuid for update;
 if not found then raise exception 'Asistencia inexistente'; end if;
 if v_a.work_date>(now() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'No se puede aprobar una asistencia de una fecha futura'; end if;
 if exists(select 1 from public.staff_payroll_lines where attendance_id=attendance_uuid) then raise exception 'Ya está liquidada'; end if;
 if v_a.approval_status='approved' then return v_a.amount_snapshot; end if;
 if v_a.attendance_kind='absent' then v_amount:=0;
 else
 select * into v_rate from public.staff_pay_rates where employee_id=v_a.employee_id and effective_from<=v_a.work_date order by effective_from desc limit 1;
 if not found or v_rate.inherit_general then
 select * into v_rate from public.staff_pay_rates where employee_id is null and effective_from<=v_a.work_date order by effective_from desc limit 1;
 end if;
 if v_rate.id is null then raise exception 'Configurá una tarifa vigente para esa fecha'; end if;
 select amount into v_amount from public.staff_rate_days where rate_id=v_rate.id and iso_day=extract(isodow from v_a.work_date);
 if not found then v_amount:=case extract(isodow from v_a.work_date) when 6 then v_rate.saturday_rate when 7 then v_rate.sunday_rate else v_rate.weekday_rate end; end if;
 select * into v_special from public.staff_special_rates where work_date=v_a.work_date and (employee_id=v_a.employee_id or employee_id is null) order by (employee_id is not null) desc limit 1;
 if found then v_amount:=round(case v_special.mode when 'fixed' then v_special.value when 'multiplier' then v_amount*v_special.value else v_amount*(1+v_special.value/100) end,2); end if;
 end if;
 if v_amount is null or v_amount<0 or v_amount>999999999999.99 or v_amount='NaN'::numeric then raise exception 'El importe calculado de la jornada supera el máximo permitido. Revisá las tarifas.'; end if;
 update public.staff_attendance set approval_status='approved',rate_id=v_rate.id,special_rate_id=v_special.id,amount_snapshot=v_amount,approved_at=now(),approved_by=auth.uid(),updated_at=now() where id=attendance_uuid;
 return v_amount;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_staff_approve_week(attendance_uuids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_count integer := 0;
begin
 if not private.is_admin() then raise exception 'No autorizado'; end if;
 if coalesce(cardinality(attendance_uuids),0) not between 1 and 140 or array_ndims(attendance_uuids)<>1
 or array_position(attendance_uuids,null) is not null
 or (select count(distinct x) from unnest(attendance_uuids) x)<>array_length(attendance_uuids,1)
 then raise exception 'Seleccioná asistencias pendientes válidas'; end if;
 for v_id in select unnest(attendance_uuids) order by 1 loop
   perform 1 from public.staff_attendance where id=v_id and approval_status='pending' for update;
   if not found then
     raise exception 'La lista incluye una asistencia ya aprobada o inexistente'; end if;
   perform public.admin_staff_approve_attendance(v_id);
   v_count:=v_count+1;
 end loop;
 return v_count;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_staff_change_special_rate(rate_uuid uuid, remove_rate boolean, special_day date DEFAULT NULL::date, special_reason text DEFAULT NULL::text, special_mode text DEFAULT NULL::text, special_value numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.staff_special_rates%rowtype;
begin
  if not coalesce(private.is_admin(),false) then raise exception 'No autorizado' using errcode='42501'; end if;
  if remove_rate is null then raise exception 'Operación inválida'; end if;
  lock table public.staff_attendance in exclusive mode;
  lock table public.staff_special_rates in share row exclusive mode;
  select * into r from public.staff_special_rates where id=rate_uuid for update;
  if not found then raise exception 'La tarifa especial ya no existe'; end if;
  if r.fixed_at is not null then raise exception 'La tarifa está fijada y no se puede modificar ni eliminar.' using errcode='55000'; end if;
  if private.staff_rate_has_history(r.employee_id,r.work_date,r.work_date+1,null,r.id) then raise exception 'La tarifa especial tiene historial protegido'; end if;
  if remove_rate then delete from public.staff_special_rates where id=r.id; return r.id; end if;
  if r.employee_id is not null and not exists(select 1 from public.staff_employees where id=r.employee_id and active) then raise exception 'Seleccioná un empleado activo'; end if;
  if special_day is null or special_mode is null or special_mode not in ('multiplier','percent','fixed') or special_value is null or special_value<0 or special_value>999999999999.99 or special_value<>round(special_value,2) or (special_mode='multiplier' and special_value<=0) or length(trim(coalesce(special_reason,''))) not between 2 and 200 then raise exception 'Fecha especial inválida'; end if;
 if (special_mode='multiplier' and special_value>100) or (special_mode='percent' and special_value>9900) then raise exception 'La tarifa especial supera el rango permitido: multiplicador hasta 100 o adicional hasta 9900%%'; end if;
  if private.staff_rate_has_history(r.employee_id,special_day,special_day+1,null,null) then raise exception 'La fecha elegida tiene historial protegido'; end if;
  update public.staff_special_rates set work_date=special_day,reason=trim(special_reason),mode=special_mode,value=special_value where id=r.id;
  return r.id;
exception when unique_violation then raise exception 'Ya existe una excepción para esa fecha y alcance';
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_staff_create_payroll_batch(employee_uuids uuid[], from_day date, to_day date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_employee uuid;
  v_payroll uuid;
  v_results jsonb := '[]'::jsonb;
begin
  if not private.is_admin() then raise exception 'No autorizado'; end if;
  if coalesce(cardinality(employee_uuids),0) not between 1 and 50 or array_ndims(employee_uuids)<>1 then
    raise exception 'Seleccioná entre 1 y 50 empleados'; end if;
  if from_day is null or to_day is null or to_day < from_day
     or to_day > (now() at time zone 'America/Argentina/Buenos_Aires')::date
     or to_day-from_day>92 then raise exception 'Período de liquidación inválido'; end if;
  if (select count(distinct x) from unnest(employee_uuids) x) <> array_length(employee_uuids,1)
    or array_position(employee_uuids,null) is not null then
    raise exception 'La selección contiene empleados repetidos o inválidos'; end if;
  for v_employee in select unnest(employee_uuids) order by 1
  loop
    v_payroll := public.admin_staff_create_payroll(v_employee,from_day,to_day,'Liquidación por lote');
    v_results := v_results || jsonb_build_array(
      jsonb_build_object('employee_id',v_employee,'payroll_id',v_payroll));
  end loop;
  return v_results;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_staff_record_payment(employee_uuid uuid, payroll_uuid uuid, payment_value numeric, payment_day date, payment_type text, payment_notes text, request_uuid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_total numeric; v_paid numeric; v_applied numeric; v_owner uuid; v_existing public.staff_payments%rowtype;
begin
 if not private.is_admin() then raise exception 'No autorizado'; end if;
 if payment_day > (now() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'No se puede registrar un pago con fecha futura'; end if;
 if request_uuid is null then raise exception 'Falta la clave de idempotencia'; end if;
 perform pg_advisory_xact_lock(hashtextextended(request_uuid::text, 6111601));
 select * into v_existing from public.staff_payments where request_key=request_uuid;
 if found then
   if v_existing.employee_id is distinct from employee_uuid
      or v_existing.payroll_id is distinct from payroll_uuid
      or v_existing.amount is distinct from payment_value
      or v_existing.paid_on is distinct from payment_day
      or v_existing.payment_kind is distinct from payment_type then
      raise exception 'Clave de idempotencia utilizada para otro movimiento';
   end if;
   return v_existing.id;
 end if;
 if payment_value is null or payment_value<=0 or payment_value>999999999999.99 or payment_value<>round(payment_value,2) or payment_day is null or payment_type is null or payment_type not in ('advance','payroll') then raise exception 'Pago inválido'; end if;
 perform 1 from public.staff_employees where id=employee_uuid for update;
 if not found then raise exception 'Empleado inexistente'; end if;
 if payment_type='advance' and not exists(select 1 from public.staff_employees where id=employee_uuid and active) then raise exception 'No se pueden registrar nuevos anticipos para un empleado inactivo'; end if;
 if payment_type='advance' and payroll_uuid is not null then raise exception 'El anticipo no se vincula a una liquidación al registrarlo'; end if;
 if payment_type='payroll' then
   select employee_id into v_owner from public.staff_payrolls where id=payroll_uuid for update;
   if v_owner is distinct from employee_uuid then raise exception 'Liquidación incorrecta'; end if;
   select coalesce(sum(rate_amount_snapshot),0) into v_total from public.staff_payroll_lines where payroll_id=payroll_uuid;
   select coalesce(sum(amount),0) into v_paid from public.staff_payments where payroll_id=payroll_uuid and reversed_at is null;
   select coalesce(sum(amount),0) into v_applied from public.staff_advance_allocations where payroll_id=payroll_uuid and reversed_at is null;
   if payment_value>round(v_total-v_paid-v_applied,2) then raise exception 'El importe supera el saldo de la liquidación'; end if;
 end if;
 insert into public.staff_payments(employee_id,payroll_id,payment_kind,amount,paid_on,notes,request_key,created_by)
 values(employee_uuid,payroll_uuid,payment_type,payment_value,payment_day,nullif(trim(coalesce(payment_notes,'')),''),request_uuid,auth.uid())
 returning id into v_id;
 return v_id;
exception when unique_violation then
 select * into v_existing from public.staff_payments where request_key=request_uuid;
 if v_existing.id is null then raise; end if;
 if v_existing.employee_id is distinct from employee_uuid
    or v_existing.payroll_id is distinct from payroll_uuid
    or v_existing.amount is distinct from payment_value
    or v_existing.paid_on is distinct from payment_day
    or v_existing.payment_kind is distinct from payment_type then
   raise exception 'Clave de idempotencia utilizada para otro movimiento';
 end if;
 return v_existing.id;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_staff_save_attendance(employee_uuid uuid, attendance_day date, attendance_value text, attendance_notes text, correction_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_old public.staff_attendance%rowtype;
begin
 if not private.is_admin() then raise exception 'No autorizado'; end if;
 if attendance_value is null or attendance_value not in ('present','absent') or attendance_day is null then raise exception 'Asistencia inválida'; end if;
 if attendance_day > (now() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'No se puede registrar una asistencia posterior a hoy'; end if;
 perform 1 from public.staff_employees where id=employee_uuid and active for update;
 if not found then raise exception 'Empleado inactivo o inexistente'; end if;
 if exists(select 1 from public.staff_payrolls where employee_id=employee_uuid and period_from<=attendance_day and period_to>=attendance_day) then
  raise exception 'El día pertenece a un período ya liquidado. No se pueden registrar nuevas asistencias';
 end if;
 select * into v_old from public.staff_attendance where employee_id=employee_uuid and work_date=attendance_day for update;
 if found then
  if exists(select 1 from public.staff_payroll_lines where attendance_id=v_old.id) then raise exception 'Asistencia liquidada: no puede modificarse'; end if;
  if v_old.approval_status='approved' and length(trim(coalesce(correction_reason,'')))<5 then
    raise exception 'Ingresá un motivo de corrección (mínimo 5 caracteres)';
  end if;
  if v_old.approval_status='approved' then
    insert into public.staff_attendance_corrections(attendance_id,previous_kind,previous_notes,previous_amount,reason,changed_by)
    values(v_old.id,v_old.attendance_kind,v_old.notes,v_old.amount_snapshot,trim(correction_reason),auth.uid());
  end if;
  update public.staff_attendance
  set attendance_kind=attendance_value,notes=nullif(trim(coalesce(attendance_notes,'')),''),
      approval_status='pending',rate_id=null,special_rate_id=null,amount_snapshot=null,approved_at=null,approved_by=null,updated_at=now()
  where id=v_old.id returning id into v_id;
 else
  insert into public.staff_attendance(employee_id,work_date,attendance_kind,notes)
  values(employee_uuid,attendance_day,attendance_value,nullif(trim(coalesce(attendance_notes,'')),''))
  returning id into v_id;
 end if;
 return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_staff_save_week(jsonb_changes jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  item jsonb;
  v_employee uuid;
  v_day date;
  v_kind text;
  v_expected uuid;
  v_existing public.staff_attendance%rowtype;
  v_count integer := 0;
  v_first date;
begin
  if not private.is_admin() then raise exception 'No autorizado'; end if;
  if jsonb_typeof(jsonb_changes) is distinct from 'array' then
    raise exception 'Seleccioná entre 1 y 140 cambios de asistencia'; end if;
  if jsonb_array_length(jsonb_changes) not between 1 and 140 then
    raise exception 'Seleccioná entre 1 y 140 cambios de asistencia'; end if;

  -- Validate the entire array before touching any row. Comparing JSON values in the
  -- loop is insufficient: two byte-identical entries previously bypassed the check.
  if exists (
    select 1 from jsonb_array_elements(jsonb_changes) as entry(value)
    group by value->>'employee_id', value->>'day'
    having count(*) > 1
  ) then raise exception 'Hay días de asistencia repetidos'; end if;

  for item in select value from jsonb_array_elements(jsonb_changes) order by value->>'employee_id', value->>'day'
  loop
    begin
    v_employee := (item->>'employee_id')::uuid;
    v_day := (item->>'day')::date;
    v_kind := item->>'kind';
    v_expected := nullif(item->>'expected_id','')::uuid;
    exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
      raise exception 'Registro de asistencia inválido: revisá el empleado y la fecha';
    end;
    if v_employee is null or v_day is null or v_kind not in ('present','absent') or v_kind is null then
      raise exception 'Registro de asistencia inválido'; end if;
    if v_day > (now() at time zone 'America/Argentina/Buenos_Aires')::date then
      raise exception 'No se pueden registrar asistencias futuras'; end if;
    if v_first is null then v_first := date_trunc('week',v_day::timestamp)::date; end if;
    if v_day < v_first or v_day > v_first+6 then
      raise exception 'Todos los cambios deben pertenecer a la misma semana'; end if;

    -- Stable lock and stale snapshot detection; never alter approved/settled records.
    perform 1 from public.staff_employees where id=v_employee and active for update;
    if not found then raise exception 'Empleado inactivo o inexistente'; end if;
    select * into v_existing from public.staff_attendance
      where employee_id=v_employee and work_date=v_day for update;
    if v_expected is distinct from v_existing.id then
      raise exception 'Las asistencias cambiaron. Actualizá la pantalla antes de guardar'; end if;
    if found and v_existing.approval_status='approved' then
      raise exception 'No se puede modificar una asistencia aprobada desde la grilla'; end if;
    if found and exists(select 1 from public.staff_payroll_lines where attendance_id=v_existing.id) then
      raise exception 'Una asistencia ya fue liquidada'; end if;
    perform public.admin_staff_save_attendance(
      v_employee, v_day, v_kind, coalesce(v_existing.notes, ''), null
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end $function$;

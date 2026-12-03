-- Explicit, irreversible confirmation of a rate version, independent of historical usage.
alter table public.staff_pay_rates add column fixed_at timestamptz, add column fixed_by uuid references public.profiles(id) on delete restrict, add constraint staff_pay_rates_fixed_pair check ((fixed_at is null) = (fixed_by is null));
alter table public.staff_special_rates add column fixed_at timestamptz, add column fixed_by uuid references public.profiles(id) on delete restrict, add constraint staff_special_rates_fixed_pair check ((fixed_at is null) = (fixed_by is null));

create function private.staff_guard_fixed_rate() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.fixed_at is not null then
    raise exception 'La tarifa está fijada y no se puede modificar ni eliminar.' using errcode='55000';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.staff_guard_fixed_rate() from public, anon, authenticated;
create trigger staff_pay_rates_guard_fixed before update or delete on public.staff_pay_rates for each row execute function private.staff_guard_fixed_rate();
create trigger staff_special_rates_guard_fixed before update or delete on public.staff_special_rates for each row execute function private.staff_guard_fixed_rate();

create function private.staff_guard_fixed_rate_day() returns trigger
language plpgsql set search_path = '' as $$
declare parent_ids uuid[];
begin
  if tg_op='INSERT' then parent_ids:=array[new.rate_id];
  elsif tg_op='DELETE' then parent_ids:=array[old.rate_id];
  else parent_ids:=array[old.rate_id,new.rate_id]; end if;
  perform 1 from public.staff_pay_rates where id=any(parent_ids) order by id for update;
  if exists(select 1 from public.staff_pay_rates where id=any(parent_ids) and fixed_at is not null) then
    raise exception 'Los importes de una tarifa fijada no se pueden modificar ni eliminar.' using errcode='55000';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.staff_guard_fixed_rate_day() from public, anon, authenticated;
create trigger staff_rate_days_guard_fixed before insert or update or delete on public.staff_rate_days for each row execute function private.staff_guard_fixed_rate_day();

create function public.admin_staff_fix_rate(rate_uuid uuid, is_special boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare found_id uuid;
begin
  if auth.uid() is null or not coalesce(private.is_admin(),false) then raise exception 'No autorizado' using errcode='42501'; end if;
  if rate_uuid is null or is_special is null then raise exception 'Tarifa inválida' using errcode='22023'; end if;
  if is_special then
    lock table public.staff_special_rates in share row exclusive mode;
    select id into found_id from public.staff_special_rates where id=rate_uuid for update;
    if found_id is null then raise exception 'La tarifa ya no existe'; end if;
    update public.staff_special_rates set fixed_at=now(),fixed_by=auth.uid() where id=found_id and fixed_at is null;
  else
    lock table public.staff_pay_rates, public.staff_rate_days in share row exclusive mode;
    select id into found_id from public.staff_pay_rates where id=rate_uuid for update;
    if found_id is null then raise exception 'La tarifa ya no existe'; end if;
    update public.staff_pay_rates set fixed_at=now(),fixed_by=auth.uid() where id=found_id and fixed_at is null;
  end if;
  return found_id;
end;
$$;
revoke all on function public.admin_staff_fix_rate(uuid,boolean) from public,anon;
grant execute on function public.admin_staff_fix_rate(uuid,boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_staff_change_daily_rate(rate_uuid uuid, remove_rate boolean, valid_from date DEFAULT NULL::date, day_values numeric[] DEFAULT NULL::numeric[], use_general boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.staff_pay_rates%rowtype; old_until date; new_until date;
begin
  if not coalesce(private.is_admin(),false) then raise exception 'No autorizado' using errcode='42501'; end if;
  if remove_rate is null then raise exception 'Operación inválida'; end if;
  -- Exclude concurrent approval (SELECT FOR UPDATE) before reading the tariff.
  lock table public.staff_attendance in exclusive mode;
  lock table public.staff_pay_rates, public.staff_rate_days in share row exclusive mode;
  select * into r from public.staff_pay_rates where id=rate_uuid for update;
  if not found then raise exception 'La tarifa ya no existe'; end if;
  if r.fixed_at is not null then raise exception 'La tarifa está fijada y no se puede modificar ni eliminar.' using errcode='55000'; end if;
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
$function$
;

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
  if private.staff_rate_has_history(r.employee_id,special_day,special_day+1,null,null) then raise exception 'La fecha elegida tiene historial protegido'; end if;
  update public.staff_special_rates set work_date=special_day,reason=trim(special_reason),mode=special_mode,value=special_value where id=r.id;
  return r.id;
exception when unique_violation then raise exception 'Ya existe una excepción para esa fecha y alcance';
end;
$function$
;

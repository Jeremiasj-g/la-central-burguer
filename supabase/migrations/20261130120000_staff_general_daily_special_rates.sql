-- DEV payroll: preserve legacy versions and snapshots; extend effective rate resolution.
alter table public.staff_pay_rates alter column employee_id drop not null;
alter table public.staff_pay_rates add column inherit_general boolean not null default false;
alter table public.staff_pay_rates add constraint staff_general_not_inherit check (employee_id is not null or not inherit_general);
create unique index staff_general_rate_date on public.staff_pay_rates(effective_from) where employee_id is null;
create table public.staff_rate_days (
 rate_id uuid not null references public.staff_pay_rates(id) on delete restrict,
 iso_day smallint not null check (iso_day between 1 and 7),
 amount numeric(14,2) not null check (amount >= 0),
 primary key(rate_id,iso_day)
);
insert into public.staff_rate_days(rate_id,iso_day,amount)
select r.id,d,case when d=6 then r.saturday_rate when d=7 then r.sunday_rate else r.weekday_rate end
from public.staff_pay_rates r cross join generate_series(1,7) d;
create table public.staff_special_rates (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid references public.staff_employees(id) on delete restrict,
 work_date date not null,
 reason text not null check(length(trim(reason)) between 2 and 200),
 mode text not null check(mode in ('multiplier','percent','fixed')),
 value numeric(14,2) not null check(value>=0),
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(employee_id,work_date)
);
create unique index staff_special_general_date on public.staff_special_rates(work_date) where employee_id is null;
alter table public.staff_attendance add column special_rate_id uuid references public.staff_special_rates(id) on delete restrict;
alter table public.staff_rate_days enable row level security;
alter table public.staff_special_rates enable row level security;
revoke all on public.staff_rate_days,public.staff_special_rates from public,anon,authenticated;
grant select on public.staff_rate_days,public.staff_special_rates to authenticated;
create policy staff_rate_days_admin_read on public.staff_rate_days for select to authenticated using ((select private.is_admin()));
create policy staff_special_rates_admin_read on public.staff_special_rates for select to authenticated using ((select private.is_admin()));
create function public.admin_staff_add_daily_rate(employee_uuid uuid,valid_from date,day_values numeric[],use_general boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not private.is_admin() then raise exception 'No autorizado'; end if;
 if valid_from is null or use_general is null or (employee_uuid is null and use_general) then raise exception 'Tarifa inválida'; end if;
 if employee_uuid is not null and not exists(select 1 from public.staff_employees where id=employee_uuid and active) then raise exception 'Seleccioná un empleado activo'; end if;
 if not use_general and (coalesce(cardinality(day_values),0)<>7 or array_ndims(day_values)<>1 or array_lower(day_values,1)<>1 or exists(select 1 from unnest(day_values) v where v is null or v<0 or v>999999999999.99 or v<>round(v,2))) then raise exception 'Ingresá siete tarifas válidas'; end if;
 insert into public.staff_pay_rates(employee_id,effective_from,weekday_rate,saturday_rate,sunday_rate,inherit_general,created_by)
 values(employee_uuid,valid_from,case when use_general then 0 else day_values[1] end,case when use_general then 0 else day_values[6] end,case when use_general then 0 else day_values[7] end,use_general,auth.uid()) returning id into v_id;
 if not use_general then insert into public.staff_rate_days select v_id,d,day_values[d] from generate_series(1,7) d; end if;
 return v_id;
 exception when unique_violation then raise exception 'Ya existe una tarifa para ese alcance y vigencia';
end $$;
create function public.admin_staff_add_special_rate(employee_uuid uuid,special_day date,special_reason text,special_mode text,special_value numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not private.is_admin() then raise exception 'No autorizado'; end if;
 if employee_uuid is not null and not exists(select 1 from public.staff_employees where id=employee_uuid and active) then raise exception 'Seleccioná un empleado activo'; end if;
 if special_day is null or special_mode is null or special_mode not in ('multiplier','percent','fixed') or special_value is null or special_value<0 or special_value>999999999999.99 or special_value<>round(special_value,2) or (special_mode='multiplier' and special_value<=0) or length(trim(coalesce(special_reason,''))) not between 2 and 200 then raise exception 'Fecha especial inválida'; end if;
 insert into public.staff_special_rates(employee_id,work_date,reason,mode,value,created_by) values(employee_uuid,special_day,trim(special_reason),special_mode,special_value,auth.uid()) returning id into v_id;
 return v_id;
 exception when unique_violation then raise exception 'Ya existe una excepción para esa fecha y alcance';
end $$;
revoke all on function public.admin_staff_add_daily_rate(uuid,date,numeric[],boolean),public.admin_staff_add_special_rate(uuid,date,text,text,numeric) from public,anon,authenticated;
grant execute on function public.admin_staff_add_daily_rate(uuid,date,numeric[],boolean),public.admin_staff_add_special_rate(uuid,date,text,text,numeric) to authenticated;
create or replace function public.admin_staff_approve_attendance(attendance_uuid uuid)
returns numeric language plpgsql security definer set search_path='' as $$
declare v_a public.staff_attendance%rowtype; v_rate public.staff_pay_rates%rowtype; v_special public.staff_special_rates%rowtype; v_amount numeric(14,2);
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
 update public.staff_attendance set approval_status='approved',rate_id=v_rate.id,special_rate_id=v_special.id,amount_snapshot=v_amount,approved_at=now(),approved_by=auth.uid(),updated_at=now() where id=attendance_uuid;
 return v_amount;
end $$;
create function private.staff_clear_special_on_pending() returns trigger language plpgsql set search_path='' as $$
begin if new.approval_status='pending' then new.special_rate_id:=null; end if; return new; end $$;
create trigger staff_clear_special_on_pending before update on public.staff_attendance for each row execute function private.staff_clear_special_on_pending();
-- Preserve the dashboard contract and add new read-only collections.
do $migration$
declare body text;
begin
 select pg_get_functiondef('public.admin_staff_dashboard(date,date)'::regprocedure) into body;
 if position('''attendance'', (select' in body)=0 then raise exception 'Dashboard contract changed'; end if;
 body:=replace(body,'''attendance'', (select','''rate_days'', (select coalesce(jsonb_agg(to_jsonb(d)), ''[]''::jsonb) from public.staff_rate_days d), ''special_rates'', (select coalesce(jsonb_agg(to_jsonb(s) order by s.work_date desc), ''[]''::jsonb) from public.staff_special_rates s), ''attendance'', (select');
 execute body;
end $migration$;

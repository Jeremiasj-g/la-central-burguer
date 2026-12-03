-- Suite de validaciones V1: fixtures aislados, rol authenticated y ROLLBACK.
begin;
set local lock_timeout='4s';
set local statement_timeout='35s';
select set_config('request.jwt.claim.sub',(select p.id::text from public.profiles p join public.user_roles ur on ur.user_id=p.id join public.roles r on r.id=ur.role_id where p.active and p.archived_at is null and r.code='admin' and r.active limit 1),true);
do $qa$
declare e uuid; e2 uuid; inactive uuid; missing uuid:='00000000-0000-0000-0000-000000000000'; rid uuid; sid uuid; rid2 uuid; sid2 uuid; sid3 uuid; aid uuid; aid2 uuid; missingrate uuid; overflow_att uuid; pay uuid; payment uuid; adv uuid; adv2 uuid; alloc uuid; revpay uuid; revalloc uuid; kpay uuid:=gen_random_uuid(); kalloc uuid:=gen_random_uuid(); days numeric[]:=array[100,100,100,100,100,100,100]::numeric[]; passed int:=0;
begin
insert into public.staff_employees(full_name,active) values('QA reversible A',true) returning id into e;
insert into public.staff_employees(full_name,active) values('QA reversible B',true) returning id into e2;
insert into public.staff_employees(full_name,active) values('QA reversible Inactivo',false) returning id into inactive;
execute 'set local role authenticated';
rid:=public.admin_staff_add_daily_rate(e,'2001-01-01',days,false);
sid:=public.admin_staff_add_special_rate(e,'2001-01-01','QA especial','multiplier',2);
perform public.admin_staff_fix_rate(rid,false);
perform public.admin_staff_fix_rate(sid,true);
rid2:=public.admin_staff_add_daily_rate(e2,'2001-01-01',days,false);
sid2:=public.admin_staff_add_special_rate(e2,'2001-01-02','QA especial','multiplier',2);
sid3:=public.admin_staff_add_special_rate(e2,'2001-02-01','QA editable','fixed',100);
aid:=public.admin_staff_save_attendance(e,'2001-01-01','present','',null);
aid2:=public.admin_staff_save_attendance(e2,'2001-01-02','present','',null);
if public.admin_staff_approve_attendance(aid)<>200 or public.admin_staff_approve_attendance(aid2)<>200 then raise exception 'fixture amount mismatch'; end if;
perform public.admin_staff_save_attendance(e,'2001-02-05','present','',null);
missingrate:=public.admin_staff_save_attendance(e2,'1900-01-01','present','',null);
perform public.admin_staff_add_daily_rate(e2,'2002-01-01',array_fill(999999999999.99::numeric,array[7]),false);
perform public.admin_staff_add_special_rate(e2,'2002-01-01','QA límite','multiplier',2);
overflow_att:=public.admin_staff_save_attendance(e2,'2002-01-01','present','',null);
pay:=public.admin_staff_create_payroll(e,'2001-01-01','2001-01-01',null);
payment:=public.admin_staff_record_payment(e,pay,100,'2001-01-01','payroll',null,kpay);
adv:=public.admin_staff_record_payment(e,null,50,'2001-01-01','advance',null,gen_random_uuid());
adv2:=public.admin_staff_record_payment(e2,null,50,'2001-01-01','advance',null,gen_random_uuid());
alloc:=public.admin_staff_apply_advance(adv,pay,30,kalloc);
if public.admin_staff_record_payment(e,pay,100,'2001-01-01','payroll',null,kpay)<>payment or public.admin_staff_apply_advance(adv,pay,30,kalloc)<>alloc then raise exception 'fixture idempotency mismatch'; end if;
revpay:=public.admin_staff_record_payment(e,null,10,'2001-01-01','advance',null,gen_random_uuid());
perform public.admin_staff_reverse_payment(revpay,'QA reversión');
revalloc:=public.admin_staff_apply_advance(adv,pay,5,gen_random_uuid());
perform public.admin_staff_reverse_allocation(revalloc,'QA reversión');
  begin
    perform public.admin_staff_add_daily_rate(e,'2001-01-01',days,false);
    raise exception 'QA: vigencia duplicada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Ya existe una tarifa$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_special_rate(e,'2001-01-01','Duplicada','multiplier',2);
    raise exception 'QA: especial duplicada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Ya existe una excepción$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_daily_rate(e,'2001-02-01',array[1,2]::numeric[],false);
    raise exception 'QA: menos de siete días aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Ingresá siete$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_daily_rate(e,'2001-02-01',array[1,1,1,1,1,1,-1]::numeric[],false);
    raise exception 'QA: negativa aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Ingresá siete$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_daily_rate(e,'2001-02-01',array[1,1,1,1,1,1,1.001]::numeric[],false);
    raise exception 'QA: fracción de centavo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Ingresá siete$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_daily_rate(inactive,'2001-02-01',days,false);
    raise exception 'QA: empleado inactivo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Seleccioná un empleado activo$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_special_rate(e,'2001-02-01','Prueba','multiplier',0);
    raise exception 'QA: multiplicador cero aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Fecha especial inválida$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_special_rate(e,'2001-02-01','','fixed',100);
    raise exception 'QA: motivo vacío aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Fecha especial inválida$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_special_rate(e,'2001-02-01','Prueba','unknown',100);
    raise exception 'QA: modalidad inválida aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Fecha especial inválida$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_change_daily_rate(rid,false,'2001-01-02',days,false);
    raise exception 'QA: editar fijada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$fijada$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_change_daily_rate(rid,true);
    raise exception 'QA: eliminar fijada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$fijada$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_change_special_rate(sid,true);
    raise exception 'QA: eliminar especial fijada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$fijada$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_change_daily_rate(rid2,false,'2001-01-02',days,false);
    raise exception 'QA: editar historial aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$historial protegido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_change_special_rate(sid2,true);
    raise exception 'QA: eliminar especial utilizada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$historial protegido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_fix_rate(missing,false);
    raise exception 'QA: confirmar inexistente aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$ya no existe$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_special_rate(e,'2001-02-01','Prueba','multiplier',101);
    raise exception 'QA: multiplicador excesivo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$rango permitido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_add_special_rate(e,'2001-02-01','Prueba','percent',9901);
    raise exception 'QA: porcentaje excesivo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$rango permitido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_change_special_rate(sid3,false,'2001-02-01','Prueba','multiplier',101);
    raise exception 'QA: editar especial fuera de rango aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$rango permitido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_attendance(e,current_date+10,'present','',null);
    raise exception 'QA: futura aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$posterior a hoy$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_attendance(e,'2001-02-01','invalid','',null);
    raise exception 'QA: estado inválido aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Asistencia inválida$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_attendance(e,'2001-02-01',null,'',null);
    raise exception 'QA: estado nulo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Asistencia inválida$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_attendance(inactive,'2001-02-01','present','',null);
    raise exception 'QA: inactivo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Empleado inactivo$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_approve_attendance(missing);
    raise exception 'QA: aprobar inexistente aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Asistencia inexistente$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_attendance(e2,'2001-01-02','absent','',null);
    raise exception 'QA: corrección sin motivo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$motivo de corrección$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_attendance(e,'2001-01-01','absent','',null);
    raise exception 'QA: modificar liquidada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$período ya liquidado$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_approve_attendance(aid);
    raise exception 'QA: aprobar liquidada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Ya está liquidada$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_approve_attendance(missingrate);
    raise exception 'QA: sin tarifa vigente aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Configurá una tarifa vigente$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_week('[]'::jsonb);
    raise exception 'QA: grilla vacía aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Seleccioná entre$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_week(null);
    raise exception 'QA: grilla nula aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Seleccioná entre$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_week('{}'::jsonb);
    raise exception 'QA: grilla objeto aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Seleccioná entre$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_week(jsonb_build_array(jsonb_build_object('employee_id',e,'day','2001-02-05','kind','present'),jsonb_build_object('employee_id',e,'day','2001-02-05','kind','present')));
    raise exception 'QA: grilla duplicada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$repetidos$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_week(jsonb_build_array(jsonb_build_object('employee_id',e2,'day','2001-01-02','kind','present')));
    raise exception 'QA: grilla obsoleta aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Actualizá la pantalla$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_week('[{"employee_id":"bad","day":"2001-02-05","kind":"present"}]'::jsonb);
    raise exception 'QA: grilla UUID inválido aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Registro de asistencia inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_save_week(jsonb_build_array(jsonb_build_object('employee_id',e,'day','2001-02-31','kind','present')));
    raise exception 'QA: grilla fecha inválida aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Registro de asistencia inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_approve_week(array[]::uuid[]);
    raise exception 'QA: aprobación masiva vacía aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Seleccioná asistencias$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_approve_week(array[aid2,aid2]);
    raise exception 'QA: aprobación masiva repetida aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Seleccioná asistencias$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_approve_week(array[aid2]);
    raise exception 'QA: aprobación masiva ya aprobada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$ya aprobada$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_approve_attendance(overflow_att);
    raise exception 'QA: desbordamiento en cálculo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$supera el máximo permitido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_create_payroll(e,'2001-02-02','2001-02-01',null);
    raise exception 'QA: período invertido aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Período inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_create_payroll(e,current_date+10,current_date+10,null);
    raise exception 'QA: período futuro aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$después de hoy$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_create_payroll(e,'2000-01-01','2001-01-01',null);
    raise exception 'QA: período mayor a 93 días aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Período inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_create_payroll(e,'2001-01-01','2001-01-02',null);
    raise exception 'QA: solapada aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$se solapa$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_create_payroll(e,'2001-02-05','2001-02-05',null);
    raise exception 'QA: asistencias pendientes aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$pendientes$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_create_payroll(e,'2001-03-01','2001-03-01',null);
    raise exception 'QA: sin asistencias aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$No hay asistencias$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_create_payroll_batch(array[]::uuid[],'2001-03-01','2001-03-01');
    raise exception 'QA: lote vacío aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Seleccioná entre$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_create_payroll_batch(array[e,e],'2001-03-01','2001-03-01');
    raise exception 'QA: lote duplicado aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$repetidos$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,null,0,'2001-01-01','advance',null,gen_random_uuid());
    raise exception 'QA: cero aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Pago inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,null,-1,'2001-01-01','advance',null,gen_random_uuid());
    raise exception 'QA: negativo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Pago inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,null,0.001,'2001-01-01','advance',null,gen_random_uuid());
    raise exception 'QA: tres decimales aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Pago inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,null,9999999999999,'2001-01-01','advance',null,gen_random_uuid());
    raise exception 'QA: desbordante aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Pago inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,null,1,'2001-01-01',null,null,gen_random_uuid());
    raise exception 'QA: tipo nulo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Pago inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,null,1,current_date+10,'advance',null,gen_random_uuid());
    raise exception 'QA: fecha futura aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$fecha futura$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,null,1,'2001-01-01','advance',null,null);
    raise exception 'QA: sin idempotencia aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Falta la clave$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,pay,101,'2001-01-01','payroll',null,kpay);
    raise exception 'QA: misma clave distinto importe aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$otro movimiento$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,pay,999,'2001-01-01','payroll',null,gen_random_uuid());
    raise exception 'QA: mayor al saldo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$supera el saldo$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e2,pay,1,'2001-01-01','payroll',null,gen_random_uuid());
    raise exception 'QA: liquidación ajena aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Liquidación incorrecta$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(e,pay,1,'2001-01-01','advance',null,gen_random_uuid());
    raise exception 'QA: anticipo vinculado aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$no se vincula$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_record_payment(inactive,null,1,'2001-01-01','advance',null,gen_random_uuid());
    raise exception 'QA: anticipo inactivo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$inactivo$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_apply_advance(adv,pay,999,gen_random_uuid());
    raise exception 'QA: excede disponible aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$supera el anticipo$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_apply_advance(adv2,pay,1,gen_random_uuid());
    raise exception 'QA: ajeno aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$otro empleado$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_apply_advance(adv,pay,-1,gen_random_uuid());
    raise exception 'QA: negativo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Importe inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_apply_advance(payment,pay,1,gen_random_uuid());
    raise exception 'QA: pago como anticipo aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Anticipo inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_apply_advance(adv,pay,1,kalloc);
    raise exception 'QA: misma clave distinto importe aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$otra aplicación$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_apply_advance(adv,pay,9999999999999,gen_random_uuid());
    raise exception 'QA: desbordante aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Importe inválido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_reverse_payment(payment,'no');
    raise exception 'QA: motivo corto aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$motivo de reversión$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_reverse_payment(adv,'Prueba reversión');
    raise exception 'QA: anticipo con aplicaciones aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$Revertí primero$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_reverse_payment(missing,'Prueba reversión');
    raise exception 'QA: movimiento inexistente aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$inexistente$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_reverse_allocation(missing,'Prueba reversión');
    raise exception 'QA: aplicación inexistente aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$inexistente$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_reverse_payment(revpay,'Prueba reversión');
    raise exception 'QA: pago revertido aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$ya revertido$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
  begin
    perform public.admin_staff_reverse_allocation(revalloc,'Prueba reversión');
    raise exception 'QA: aplicación revertida aceptado' using errcode='XX000';
  exception when others then
    if sqlstate not in ('P0001','55000','22023','42501') or position(lower($m$ya revertida$m$) in lower(sqlerrm))=0 then raise; end if;
    passed:=passed+1;
  end;
if passed<>70 then raise exception 'QA incompleta'; end if;
-- A former employee may still receive a payment for an outstanding payroll.
execute 'reset role';
update public.staff_employees set active=false where id=e;
execute 'set local role authenticated';
perform public.admin_staff_record_payment(e,pay,70,'2001-01-01','payroll',null,gen_random_uuid());
perform set_config('qa.validation_passed',passed::text,true);
end $qa$;
select current_setting('qa.validation_passed')::int passed;
rollback;

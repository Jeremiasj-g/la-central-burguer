/* eslint-disable @typescript-eslint/no-require-imports -- Node tests and CLI scripts intentionally use CommonJS. */
'use strict';
const {test,describe}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');

const source=name=>readFileSync(path.resolve(process.cwd(),name),'utf8');
const page=source('src/features/personal/pages/PersonalAdminPage.tsx');
const week=source('src/features/personal/components/WeeklyAttendanceGrid.tsx');
const modal=source('src/features/personal/components/StaffEditorModal.tsx');
const receipt=source('src/features/personal/components/PayrollReceiptModal.tsx');
const access=source('src/features/personal/services/staff-payroll.service.ts');

describe('Contratos de UI / estados, navegación y accesibilidad',()=>{
  test('guardado y aprobación permanecen operaciones distintas',()=>{
    assert.match(page,/saveStaffWeek\(changes\)/);
    assert.match(page,/approveStaffWeek\(ids\)/);
    assert.match(page,/confirmOperation === 'week'|confirmOperation==='week'/);
  });
  test('liquidaciones por lote requieren una confirmación explícita',()=>{
    assert.match(page,/createStaffPayrollBatch\(ids,from,to\)/);
    assert.match(page,/ConfirmDialog/);
    assert.match(page,/Generar liquidaciones/);
  });
  test('borradores sin guardar bloquean navegación',()=>{
    assert.match(page,/useAdminUnsavedChanges\(dirty\)/);
    assert.match(page,/Object\.keys\(weeklyDraft\)\.length/);
  });
  test('guardado masivo no intenta registrar jornadas mediante clic directo',()=>{
    assert.match(week,/onSave/);
    assert.doesNotMatch(week,/saveStaffWeek\(/);
  });
  test('se distinguen presente, ausente y sin registrar',()=>{
    assert.match(week,/✓ Presente/);
    assert.match(week,/— Ausente/);
    assert.match(week,/Vacío: sin registrar/);
  });
  test('detalle de asistencias se expande mediante altura, no mediante fade',()=>{
    assert.match(week,/grid-rows-\[1fr\]/);
    assert.match(week,/grid-rows-\[0fr\]/);
    assert.match(week,/transition-\[grid-template-rows\]/);
    assert.match(week,/motion-reduce:transition-none/);
    assert.match(week,/aria-expanded/);
    assert.match(week,/inert=\{expanded!==employee\.id\}/);
  });
  test('tabla semanal permite navegación a semanas anteriores',()=>{
    assert.match(week,/Semana anterior/);
    assert.match(week,/Semana siguiente/);
  });
  test('campos históricos bloquean fechas futuras',()=>{
    assert.match(modal,/maxDate=\{today\}/);
    assert.match(page,/No se puede registrar una asistencia posterior a hoy/);
  });
  test('los usuarios con rol Personal se enlazan sin alta independiente',()=>{
    assert.doesNotMatch(page,/saveStaffEmployee/);
    assert.match(page,/ROUTES\.adminUsuarios/);
  });
  test('exportación es .xlsx y usa los movimientos filtrados',()=>{
    assert.match(page,/exportStaffMovementsExcel\(displayedPayments/);
    assert.match(page,/movimientos-personal-\$\{today\}\.xlsx/);
  });
  test('comprobante señala explícitamente que no es recibo legal',()=>{
    assert.match(receipt,/No es un recibo de sueldo legal/);
    assert.match(receipt,/Imprimir \/ PDF/);
  });
  test('no se confía en ocultar el botón para proteger la base',()=>{
    assert.match(access,/admin_staff_save_week/);
    assert.match(access,/admin_staff_approve_week/);
    assert.match(access,/central-burguer-dev/);
  });
});


describe('Personal / estándar de filas alternadas',()=>{
  test('las cuatro tablas usan fondos alternados y la grilla cuenta empleados, no filas auxiliares',()=>{
    for(const name of ['StaffTable','PayrollBatchReview','PayrollReceiptModal','WeeklyAttendanceGrid']){
      const source=require('node:fs').readFileSync('src/features/personal/components/'+name+'.tsx','utf8');
      assert.ok(source.includes('bg-[#F3F4F6]'));
      assert.ok(source.includes(name==='WeeklyAttendanceGrid'?'index % 2 === 0':'even:bg-[#F3F4F6]'));
    }
  });
  test('la vista previa permite ordenar y paginar sin limitar la selección masiva',()=>{
    const source=require('node:fs').readFileSync('src/features/personal/components/PayrollBatchReview.tsx','utf8');
    assert.match(source,/aria-sort=/);
    assert.match(source,/<TablePagination/);
    assert.match(source,/ready\.map\(row=>row\.id\)/);
  });
});


describe('Personal / encabezados de tabla',()=>{
  test('todas las tablas conservan la línea gris sutil bajo el encabezado',()=>{
    for(const name of ['StaffTable','WeeklyAttendanceGrid','PayrollBatchReview','PayrollReceiptModal']){
      const source=require('node:fs').readFileSync('src/features/personal/components/'+name+'.tsx','utf8');
      assert.match(source,/<thead className="[^"]*border-b border-b-\[#D1D5DB\]/);
    }
  });
  test('el skeleton mantiene el borde inferior del encabezado',()=>{
    assert.match(page,/h-11 border-b border-b-\[#D1D5DB\] bg-neutral-100/);
  });
});


test('la primera fila de vista previa no pisa el borde inferior del encabezado',()=>{
  const preview=source('src/features/personal/components/PayrollBatchReview.tsx');
  assert.match(preview,/border-t border-neutral-100 first:border-t-0 odd:bg-white/);
});


test('las recargas no desmontan tablas y la consulta histórica es independiente',()=>{
  assert.match(page,/readPendingStaffAttendance\(today\)/);
  assert.match(page,/tab === 'attendance' && !initialLoading/);
  assert.match(week,/Semana actual/);
  assert.match(week,/Ir a la semana más antigua/);
  assert.match(week,/bg-red-100/);
  assert.match(week,/min-h-\[440px\]/);
});


test('los filtros de pagos reutilizan la identidad visual de las pestañas principales',()=>{
  assert.match(page,/className=\{staffTabClass\(tab === id\)\}/);
  assert.match(page,/className=\{staffTabClass\(paymentView === value\)\}/);
  assert.equal((page.match(/className=\{staffTabListClass\}/g)||[]).length,2);
  assert.match(page,/aria-pressed=\{paymentView===value\}/);
  assert.match(page,/onClick=\{\(\)=>setPaymentView\(value\)\}/);
});

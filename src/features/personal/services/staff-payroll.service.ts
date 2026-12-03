import { env, requireSupabaseConfigured } from '@/lib/config/env';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type { StaffDashboard, StaffAttendanceKind, StaffPaymentKind } from '../types/staff-payroll.types';

type RpcError = { message: string; code?: string } | null;

// Business errors are deliberately raised by the staff RPCs. Database internals
// and transport failures must not leak through to the user or imply a rollback
// when the result of a request is unknown.
export function staffRpcErrorMessage(error: NonNullable<RpcError>): string {
  if (error.message === 'No autorizado' || error.code === '42501' || error.code === 'PGRST301') return 'No autorizado. Verificá tu sesión y permisos.';
  if (error.code === 'P0001' || error.code === '55000') return error.message;
  if (error.code === '22003') return 'El importe supera el máximo permitido.';
  if (['22023','22P02','22007','22008','23502','23514','23503'].includes(error.code ?? '')) return 'Hay datos inválidos o incompletos. Revisá los campos e intentá nuevamente.';
  if (error.code === '23505') return 'Ya existe un registro con esos datos. Actualizá la información antes de continuar.';
  if (['40001','40P01','55P03'].includes(error.code ?? '')) return 'La información está siendo actualizada. Reintentá la operación.';
  return 'No se pudo confirmar la operación. Actualizá la información antes de volver a intentarlo.';
}
type RpcInvoker = <T>(name: string, args?: Record<string, unknown>) => PromiseLike<{ data: T | null; error: RpcError }>;

// Keep DEV and PROD independent; use only the configured client, never a fallback.
const staffHosts = new Set(['vsfcjmyiiviyydvbdlrn.supabase.co','nryrcodrtmsrsqstozjj.supabase.co']);
function requireStaffEnvironment() {
  const url = new URL(env.supabaseUrl);
  if (url.protocol !== 'https:' || url.port || !staffHosts.has(url.hostname)) {
    throw new Error('Pago a empleados está habilitado únicamente para Supabase central-burguer-dev y central-burguer. Revisá la configuración.');
  }
}

async function staffRpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  requireSupabaseConfigured('gestionar pagos a empleados');
  requireStaffEnvironment();
  const client = getSupabaseBrowserClient();
  const invoke = client.rpc.bind(client) as unknown as RpcInvoker;
  let response: { data: T | null; error: RpcError };
  try {
    response = await invoke<T>(name, args);
  } catch {
    throw new Error('No se pudo confirmar la operación. Verificá tu conexión y actualizá la información antes de reintentar.');
  }
  const { data, error } = response;
  if (error) throw new Error(staffRpcErrorMessage(error));
  return data as T;
}

export const readStaffDashboard = (fromDay: string, toDay: string) =>
  staffRpc<StaffDashboard>('admin_staff_dashboard', { from_day: fromDay, to_day: toDay });

// Consultar sólo pendientes de todo el historial mediante la política RLS de lectura administrativa existente.
export async function readPendingStaffAttendance(today: string): Promise<import('../types/staff-payroll.types').StaffAttendance[]> {
  requireSupabaseConfigured('consultar asistencias pendientes');
  requireStaffEnvironment();
  const client = getSupabaseBrowserClient();
  const result: import('../types/staff-payroll.types').StaffAttendance[] = [];
  // Cursor estable por PK; no depender del límite de filas de PostgREST.
  let cursor: string | null = null;
  for (;;) {
    let query = client.from('staff_attendance').select('*').eq('approval_status','pending')
      .lte('work_date',today).order('id',{ascending:true}).limit(200);
    if(cursor) query=query.gt('id',cursor);
    const {data,error}=await query;
    if(error) throw new Error(staffRpcErrorMessage(error));
    const rows=(data ?? []) as unknown as import('../types/staff-payroll.types').StaffAttendance[];
    result.push(...rows);
    if(!rows.length) return result;
    cursor=rows[rows.length-1].id;
  }
}

export const addStaffRate = (employeeId: string, effectiveFrom: string, weekday: number, saturday: number, sunday: number) =>
  staffRpc<string>('admin_staff_add_rate', {
    employee_uuid: employeeId, valid_from: effectiveFrom,
    weekday_value: weekday, saturday_value: saturday, sunday_value: sunday,
  });

export const saveStaffAttendance = (
  employeeId: string, day: string, kind: StaffAttendanceKind, notes: string, reason: string,
) => staffRpc<string>('admin_staff_save_attendance', {
  employee_uuid: employeeId, attendance_day: day, attendance_value: kind,
  attendance_notes: notes, correction_reason: reason || null,
});

export const approveStaffAttendance = (id: string) =>
  staffRpc<number>('admin_staff_approve_attendance', { attendance_uuid: id });

export const createStaffPayroll = (employeeId: string, fromDay: string, toDay: string, notes: string) =>
  staffRpc<string>('admin_staff_create_payroll', {
    employee_uuid: employeeId, from_day: fromDay, to_day: toDay, payroll_notes: notes,
  });

export const recordStaffPayment = (
  employeeId: string, payrollId: string | null, amount: number, date: string,
  kind: StaffPaymentKind, notes: string, requestKey: string,
) => staffRpc<string>('admin_staff_record_payment', {
  employee_uuid: employeeId, payroll_uuid: payrollId, payment_value: amount,
  payment_day: date, payment_type: kind, payment_notes: notes, request_uuid: requestKey,
});

export const applyStaffAdvance = (advanceId: string, payrollId: string, amount: number, requestKey: string) =>
  staffRpc<string>('admin_staff_apply_advance', {
    advance_uuid: advanceId, payroll_uuid: payrollId, allocation_value: amount, request_uuid: requestKey,
  });

export const reverseStaffPayment = (id: string, reason: string) =>
  staffRpc<void>('admin_staff_reverse_payment', { payment_uuid: id, reverse_reason: reason });

export const reverseStaffAllocation = (id: string, reason: string) =>
  staffRpc<void>('admin_staff_reverse_allocation', { allocation_uuid: id, reverse_reason: reason });

export interface StaffWeekChange {
  employee_id: string;
  day: string;
  kind: StaffAttendanceKind;
  expected_id: string | null;
}
export const saveStaffWeek = (changes: StaffWeekChange[]) =>
  staffRpc<number>('admin_staff_save_week', { jsonb_changes: changes });

export const createStaffPayrollBatch = (ids: string[], fromDay: string, toDay: string) =>
  staffRpc<{ employee_id: string; payroll_id: string }[]>('admin_staff_create_payroll_batch', {
    employee_uuids: ids, from_day: fromDay, to_day: toDay,
  });

export const approveStaffWeek = (ids: string[]) =>
  staffRpc<number>('admin_staff_approve_week', { attendance_uuids: ids });

export const addStaffDailyRate=(employeeId:string|null,from:string,days:(number|undefined)[],inherit:boolean)=>
 staffRpc<string>('admin_staff_add_daily_rate',{employee_uuid:employeeId,valid_from:from,day_values:inherit?null:days,use_general:inherit});
export const addStaffSpecialRate=(employeeId:string|null,day:string,reason:string,mode:string,value:number)=>
 staffRpc<string>('admin_staff_add_special_rate',{employee_uuid:employeeId,special_day:day,special_reason:reason,special_mode:mode,special_value:value});

export const changeStaffDailyRate = (id: string, from: string, days: (number|undefined)[], inherit: boolean) =>
  staffRpc<string>('admin_staff_change_daily_rate', {rate_uuid:id,remove_rate:false,valid_from:from,day_values:inherit?null:days,use_general:inherit});
export const changeStaffSpecialRate = (id: string, day: string, reason: string, mode: string, value: number) =>
  staffRpc<string>('admin_staff_change_special_rate', {rate_uuid:id,remove_rate:false,special_day:day,special_reason:reason,special_mode:mode,special_value:value});
export const deleteStaffRate = (id: string, special: boolean) =>
  staffRpc<string>(special?'admin_staff_change_special_rate':'admin_staff_change_daily_rate',{rate_uuid:id,remove_rate:true});

export const fixStaffRate = (id: string, special: boolean) =>
  staffRpc<string>('admin_staff_fix_rate', {rate_uuid:id,is_special:special});

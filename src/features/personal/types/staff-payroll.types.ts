export type StaffAttendanceKind = 'present' | 'absent';
export type StaffApprovalStatus = 'pending' | 'approved';
export type StaffPaymentKind = 'advance' | 'payroll';

export interface StaffEmployee {
  id: string;
  full_name: string;
  notes: string | null;
  profile_id: string | null;
  active: boolean;
  created_at: string;
}
export interface StaffRate {
  fixed_at?: string | null;
  fixed_by?: string | null;
  history_locked?: boolean;
  id: string;
  employee_id: string | null;
  inherit_general?: boolean;
  effective_from: string;
  weekday_rate: number;
  saturday_rate: number;
  sunday_rate: number;
}
export interface StaffAttendance {
  id: string;
  employee_id: string;
  work_date: string;
  attendance_kind: StaffAttendanceKind;
  approval_status: StaffApprovalStatus;
  notes: string | null;
  rate_id: string | null;
  special_rate_id?: string | null;
  amount_snapshot: number | null;
}
export interface StaffPayroll {
  id: string;
  employee_id: string;
  period_from: string;
  period_to: string;
  notes: string | null;
  posted_at: string;
}
export interface StaffPayrollLine {
  id: string;
  payroll_id: string;
  attendance_id: string;
  rate_amount_snapshot: number;
}
export interface StaffPayment {
  id: string;
  employee_id: string;
  payroll_id: string | null;
  payment_kind: StaffPaymentKind;
  amount: number;
  paid_on: string;
  notes: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
}
export interface StaffAdvanceAllocation {
  id: string;
  advance_id: string;
  payroll_id: string;
  amount: number;
  reversed_at: string | null;
  reversal_reason: string | null;
}
export interface StaffDashboard {
  employees: StaffEmployee[];
  rates: StaffRate[];
  rate_days?: {rate_id:string;iso_day:number;amount:number}[];
  special_rates?: StaffSpecialRate[];
  attendance: StaffAttendance[];
  payrolls: StaffPayroll[];
  lines: StaffPayrollLine[];
  payments: StaffPayment[];
  allocations: StaffAdvanceAllocation[];
}
export interface StaffPayrollBalance {
  gross: number;
  paid: number;
  applied: number;
  pending: number;
}
export function getPayrollBalance(id: string, dashboard: StaffDashboard): StaffPayrollBalance {
  const gross = dashboard.lines.filter((line) => line.payroll_id === id)
    .reduce((sum, line) => sum + Number(line.rate_amount_snapshot), 0);
  const paid = dashboard.payments.filter((pay) => pay.payroll_id === id && !pay.reversed_at)
    .reduce((sum, pay) => sum + Number(pay.amount), 0);
  const applied = dashboard.allocations.filter((allocation) => allocation.payroll_id === id && !allocation.reversed_at)
    .reduce((sum, allocation) => sum + Number(allocation.amount), 0);
  return { gross, paid, applied, pending: Math.max(0, Math.round((gross - paid - applied) * 100) / 100) };
}
export function getUnallocatedAdvance(id: string, dashboard: StaffDashboard): number {
  const advance = dashboard.payments.find((payment) => payment.id === id);
  if (!advance || advance.payment_kind !== 'advance' || advance.reversed_at) return 0;
  const allocated = dashboard.allocations.filter((item) => item.advance_id === id && !item.reversed_at)
    .reduce((sum, item) => sum + Number(item.amount), 0);
  return Math.max(0, Math.round((Number(advance.amount) - allocated) * 100) / 100);
}

export type StaffAmountMode = 'manual' | 'full' | 'percent';

export function staffAmountLimit(payrollId: string, dashboard: StaffDashboard, advanceId?: string): number {
  if (!dashboard.payrolls.some(row => row.id === payrollId)) return 0;
  const pending = getPayrollBalance(payrollId, dashboard).pending;
  return advanceId === undefined ? pending : Math.min(pending, getUnallocatedAdvance(advanceId, dashboard));
}

export function resolveStaffAmount(mode: StaffAmountMode, limit: number, manual?: number, percent?: number): number | undefined {
  if (!Number.isFinite(limit) || limit <= 0) return undefined;
  const cents = Math.round(limit * 100);
  if (mode === 'full') return cents / 100;
  if (mode === 'percent') {
    if (percent === undefined || !Number.isFinite(percent) || percent <= 0 || percent > 100) return undefined;
    const amount = Math.round(cents * percent / 100);
    return amount > 0 ? amount / 100 : undefined;
  }
  if (manual === undefined || !Number.isFinite(manual) || manual <= 0 || manual > limit ||
    Math.abs(manual * 100 - Math.round(manual * 100)) > 0.000001) return undefined;
  return manual;
}

export interface StaffSpecialRate {fixed_at?:string|null;fixed_by?:string|null;history_locked?:boolean;id:string;employee_id:string|null;work_date:string;reason:string;mode:'multiplier'|'percent'|'fixed';value:number}
export const STAFF_DAYS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'] as const;
export function effectiveStaffRate(rates:StaffRate[],employeeId:string,day:string):StaffRate|undefined {
 const latest=(id:string|null)=>rates.filter(r=>r.employee_id===id && r.effective_from<=day).sort((a,b)=>b.effective_from.localeCompare(a.effective_from))[0];
 const individual=latest(employeeId);
 return individual&&!individual.inherit_general?individual:latest(null);
}
export function staffRateDay(rate:StaffRate,day:number,dashboard:Pick<StaffDashboard,'rate_days'>):number {
 return Number(dashboard.rate_days?.find(r=>r.rate_id===rate.id&&r.iso_day===day)?.amount ?? (day===6?rate.saturday_rate:day===7?rate.sunday_rate:rate.weekday_rate));
}

export type StaffRateContext = Pick<StaffDashboard, 'rates' | 'rate_days' | 'special_rates'>;
export interface StaffRateExplanation {
  reason: string;
  rule: string;
  base: number | null;
  adjustment: number | null;
}

/** Explain only the references captured when the attendance was approved.
 * Never infer a historical exception from a date or today's effective tariff.
 * The approved/liquidated amount remains the authoritative snapshot.
 */
export function explainStaffRate(attendance: StaffAttendance | undefined, context: StaffRateContext, snapshot?: number): StaffRateExplanation | null {
  if (!attendance || attendance.approval_status !== 'approved' || attendance.attendance_kind !== 'present'
      || attendance.amount_snapshot == null) return null;
  const total = snapshot ?? Number(attendance.amount_snapshot);
  if (!Number.isFinite(total)) return null;
  const rate = context.rates.find(row => row.id === attendance.rate_id);
  const date = new Date(attendance.work_date + 'T12:00:00Z');
  const day = ((date.getUTCDay() + 6) % 7) + 1;
  const base = rate && Number.isFinite(day) ? staffRateDay(rate, day, context) : null;
  const special = attendance.special_rate_id ? context.special_rates?.find(row => row.id === attendance.special_rate_id) : undefined;
  if (attendance.special_rate_id) {
    if (!special) return { reason: 'Tarifa especial aplicada', rule: 'Motivo no disponible', base: null, adjustment: null };
    const value = Number(special.value);
    const rule = special.mode === 'multiplier' ? '×' + value.toLocaleString('es-AR') : special.mode === 'percent' ? '+' + value.toLocaleString('es-AR') + '%' : 'Importe fijo';
    const expected = base === null ? null : special.mode === 'fixed' ? value : special.mode === 'multiplier' ? base * value : base * (1 + value / 100);
    const matches = base !== null && Number.isFinite(base) && expected !== null && Math.abs(Math.round(expected * 100) - Math.round(total * 100)) <= 1;
    return { reason: special.reason, rule, base: matches ? base : null, adjustment: matches && base !== null ? Math.round((total - base) * 100) / 100 : null };
  }
  if (!rate || base === null || !Number.isFinite(base)) return null;
  const monday = Number(context.rate_days?.find(row => row.rate_id === rate.id && row.iso_day === 1)?.amount ?? rate.weekday_rate);
  if (day !== 1 && Number.isFinite(monday) && base !== monday && Math.round(base * 100) === Math.round(total * 100)) {
    return { reason: 'Tarifa de ' + STAFF_DAYS[day - 1].toLocaleLowerCase('es'), rule: rate.employee_id ? 'Particular' : 'General', base: null, adjustment: null };
  }
  return null;
}

export const STAFF_MAX_AMOUNT = 999999999999.99;
export const STAFF_MAX_MULTIPLIER = 100;
export const STAFF_MAX_PERCENT = 9900;
export function staffSpecialLimit(mode: StaffSpecialRate['mode']): number {
  return mode === 'multiplier' ? STAFF_MAX_MULTIPLIER : mode === 'percent' ? STAFF_MAX_PERCENT : STAFF_MAX_AMOUNT;
}
export function validStaffMoney(value: number | undefined, allowZero = true): value is number {
  return value !== undefined && Number.isFinite(value) && (allowZero ? value >= 0 : value > 0) && value <= STAFF_MAX_AMOUNT && Number(value.toFixed(2)) === value;
}

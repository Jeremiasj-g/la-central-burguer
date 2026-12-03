'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CreditCard, Download, Lock, Pencil, Plus, RefreshCw, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { toast } from 'react-toastify';
import { Button } from '@/shared/components/ui/Button';
import { adminTabListClass as staffTabListClass, adminTabClass as staffTabClass } from '@/shared/components/ui/admin-tab.styles';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { formatCurrency } from '@/shared/utils/format.utils';
import { ROUTES } from '@/shared/constants/routes';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import {
  addStaffDailyRate, addStaffSpecialRate, changeStaffDailyRate, changeStaffSpecialRate, deleteStaffRate, fixStaffRate, applyStaffAdvance, approveStaffAttendance, createStaffPayroll,
  readStaffDashboard, readPendingStaffAttendance, recordStaffPayment, reverseStaffAllocation, reverseStaffPayment,
  saveStaffAttendance, saveStaffWeek, createStaffPayrollBatch, approveStaffWeek,
} from '../services/staff-payroll.service';
import { StaffEditorModal, type StaffEditor } from '../components/StaffEditorModal';
import { StaffTable, type StaffColumn } from '../components/StaffTable';
import { StaffEmployeeName } from '../components/StaffEmployeeName';
import { WeeklyAttendanceGrid, attendanceWeek, type AttendanceDraft } from '../components/WeeklyAttendanceGrid';
import { PayrollBatchReview } from '../components/PayrollBatchReview';
import { PayrollReceiptModal } from '../components/PayrollReceiptModal';
import { AttendanceSaveConfirmModal } from '../components/AttendanceSaveConfirmModal';
import { exportStaffMovementsExcel } from '../utils/staff-ledger-export.utils';
import {
  staffButtonPrimary, staffButtonSecondary, staffButtonExport, staffButtonTable,
} from '../components/staff-button.styles';
import {
  getPayrollBalance, getUnallocatedAdvance, staffAmountLimit, resolveStaffAmount, effectiveStaffRate, staffRateDay, STAFF_DAYS, validStaffMoney, staffSpecialLimit, type StaffRate, type StaffSpecialRate, type StaffAttendance,
  type StaffDashboard, type StaffEmployee, type StaffPayment, type StaffPayroll,
  type StaffAdvanceAllocation,
} from '../types/staff-payroll.types';

type Tab = 'employees' | 'rates' | 'attendance' | 'payrolls' | 'payments';
const TABS: { id: Tab; label: string }[] = [
  { id: 'employees', label: 'Personal' },
  { id: 'rates', label: 'Tarifas' },
  { id: 'attendance', label: 'Asistencias' },
  { id: 'payrolls', label: 'Liquidaciones' },
  { id: 'payments', label: 'Pagos' },
];
const EMPTY: StaffDashboard = {
  employees: [], rates: [], attendance: [], payrolls: [], lines: [], payments: [], allocations: [],
};
const rowId = <T extends { id: string }>(row: T) => row.id;
function argentinaDay() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}
const dayLabel = (date: string) => date.split('-').reverse().join('/');
const money = (value: number) => formatCurrency(Math.round(value * 100) / 100);
const actionClass = staffButtonTable;


function TableLoading() {
  return <div className="animate-pulse overflow-hidden rounded-[15px] border border-neutral-200 bg-white">
    <div className="h-11 border-b border-b-[#D1D5DB] bg-neutral-100"/>
    {Array.from({ length: 6 }, (_, index) => (
      <div key={index} className="flex h-14 items-center gap-5 border-t border-neutral-100 px-4">
        <div className="h-3 w-1/3 rounded bg-neutral-100"/><div className="h-3 w-1/4 rounded bg-neutral-100"/>
        <div className="ml-auto h-3 w-1/6 rounded bg-neutral-100"/>
      </div>
    ))}
  </div>;
}

export function PersonalAdminPage() {
  const today = argentinaDay();
  const [from, setFrom] = useState(today.slice(0, 7) + '-01');
  const [to, setTo] = useState(today);
  const [tab, setTab] = useState<Tab>('employees');
  const [rateToFix,setRateToFix]=useState<{id:string;special:boolean;label:string;date:string}|null>(null);
  const [rateToDelete,setRateToDelete]=useState<{id:string;special:boolean;label:string}|null>(null);
  const [rateView,setRateView]=useState<'general'|'individual'|'special'|'history'>('general');
  const [weeklyDraft, setWeeklyDraft] = useState<AttendanceDraft>({});
  const [weekAnchor, setWeekAnchor] = useState(today);
  const [confirmOperation, setConfirmOperation] = useState<'week' | 'batch' | 'approve' | null>(null);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [approvalIds, setApprovalIds] = useState<string[]>([]);
  const [paymentView, setPaymentView] = useState<'all' | 'advance' | 'payroll'>('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dashboard, setDashboard] = useState<StaffDashboard>(EMPTY);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadedKey,setLoadedKey] = useState('');
  const [pendingHistory,setPendingHistory] = useState<StaffAttendance[]>([]);
  const [pendingError,setPendingError] = useState(false);
  const [pendingLoading,setPendingLoading] = useState(true);
  const requestKey = `${from}:${to}:${weekAnchor}:${revision}`;
  const [failedKey,setFailedKey] = useState('');
  const loadFailed = failedKey === requestKey;
  const refreshing = loading || (!loadFailed && loadedKey !== requestKey);
  const initialLoading = !loadedKey && refreshing;
  const dataUnavailable = refreshing || loadFailed;
  const [busy, setBusy] = useState(false);
  const actionInFlight = useRef(false);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<StaffEditor | null>(null);
  const [receipt, setReceipt] = useState<{payroll:StaffPayroll; data:StaffDashboard}|null>(null);
  const [editorInitial, setEditorInitial] = useState('');
  const dirty = Boolean(editor && JSON.stringify(editor) !== editorInitial)
    || Object.keys(weeklyDraft).length > 0;
  const requestNavigation = useAdminUnsavedChanges(dirty);

  useEffect(() => {
    let active = true;
    // Include the selected attendance week alongside the payroll preview period.
    const days = attendanceWeek(weekAnchor);
    const weekFrom = days[0].day;
    const weekTo = days[6].day;
    // A cleared/invalid preview range must not break the weekly attendance lookup.
    const validPeriod = from.length===10 && to.length===10 && from<=to;
    const periodFrom = validPeriod ? from : weekFrom;
    const periodTo = validPeriod ? to : weekTo;
    const start = periodFrom < weekFrom ? periodFrom : weekFrom;
    const end = periodTo > weekTo ? periodTo : weekTo;
    const spanDays = Math.round((Date.parse(end+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000);
    const request = spanDays <= 366
      ? readStaffDashboard(start,end)
      : Promise.all([
          readStaffDashboard(periodFrom,periodTo),
          readStaffDashboard(weekFrom,weekTo),
        ]).then(([period,weekly]) => ({
          ...period,
          attendance: Array.from(new Map(
            [...period.attendance,...weekly.attendance].map(a=>[a.id,a])
          ).values()),
        }));
    queueMicrotask(() => { if (active) setLoading(true); });
    request.then((result) => {
      if (!active) return;
      setDashboard(result);
      setEmployeeFilter(current => current === 'all' || result.employees.some(employee => employee.id === current && employee.active) ? current : 'all');
      setLoadedKey(requestKey);
      setFailedKey('');
      setError('');
    }).catch((caught: unknown) => {
      if (!active) return;
      setFailedKey(requestKey);
      setError(caught instanceof Error ? caught.message : 'No se pudieron cargar los datos del personal.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to, weekAnchor, revision, requestKey]);

  useEffect(()=>{
    let active=true;
    queueMicrotask(()=>{if(active){setPendingLoading(true);setPendingError(false);}});
    readPendingStaffAttendance(today).then(rows=>{if(active)setPendingHistory(rows);})
      .catch(()=>{if(active)setPendingError(true);})
      .finally(()=>{if(active)setPendingLoading(false);});
    return ()=>{active=false;};
  },[today,revision]);

  const employeesById = useMemo(() => new Map(dashboard.employees.map((employee) => [employee.id, employee])), [dashboard]);
  const latestRates = useMemo(()=>new Map(dashboard.employees.map(e=>[e.id,effectiveStaffRate(dashboard.rates,e.id,today)])),[dashboard,today]);
  const nameFor = (employeeId: string) => employeesById.get(employeeId)?.full_name ?? 'Empleado';
  const activeEmployees = useMemo(() => dashboard.employees.filter(employee => employee.active), [dashboard.employees]);
  const eligible = (employeeId: string) =>
    employeesById.get(employeeId)?.active === true
    && (employeeFilter === 'all' || employeeFilter === employeeId)
    && nameFor(employeeId).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .includes(search.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim());
  const displayedEmployees = activeEmployees.filter((employee) => eligible(employee.id));
  const displayedPayrolls = dashboard.payrolls.filter((item) => eligible(item.employee_id));
  const displayedPayments = dashboard.payments.filter((item) => eligible(item.employee_id)
    && (paymentView === 'all' || item.payment_kind === paymentView));
  const displayedAllocations = dashboard.allocations.filter((item) =>
    eligible(dashboard.payrolls.find((p) => p.id === item.payroll_id)?.employee_id ?? ''));

  const openEditor = (next: StaffEditor) => {
    setEditorInitial(JSON.stringify(next));
    setEditor(next);
  };
  const closeEditor = () => { if (!busy) requestNavigation(() => setEditor(null)); };
  const refresh = () => setRevision((value) => value + 1);
  const discardAndRefresh = () => requestNavigation(() => { setWeeklyDraft({}); setEditor(null); refresh(); });
  async function runAction(task: () => Promise<unknown>, success: string) {
    if (actionInFlight.current || dataUnavailable) return false;
    actionInFlight.current = true;
    setBusy(true);
    try {
      await task();
      setEditor(null);
      toast.success(success);
      refresh();
      return true;
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'No se pudo confirmar la operación. Actualizá la información antes de reintentar.');
      return false;
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }

  function exportMovements() {
    if (!displayedPayments.length) return;
    try {
      exportStaffMovementsExcel(displayedPayments, nameFor, `movimientos-personal-${today}.xlsx`);
      toast.success('Movimientos exportados a Excel.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo exportar el archivo Excel.');
    }
  }

  async function showReceipt(payroll: StaffPayroll) {
    if (busy) return;
    setBusy(true);
    try {
      const detail = await readStaffDashboard(payroll.period_from, payroll.period_to);
      setReceipt({ payroll, data: detail });
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'No se pudo abrir el comprobante.');
    } finally {
      setBusy(false);
    }
  }

  function editAttendance(attendance?: StaffAttendance) {
    openEditor({
      type: 'attendance', employeeId: attendance?.employee_id ?? '',
      day: attendance?.work_date ?? today, kind: attendance?.attendance_kind ?? 'present',
      notes: attendance?.notes ?? '', reason: '',
      previouslyApproved: attendance?.approval_status === 'approved',
      locked: Boolean(attendance),
    });
  }
  function newRate(employeeId = '') {
    openEditor({ type: 'rate', employeeId, from: today, days: Array(7).fill(undefined), inherit:false });
  }
  function editRate(rate: StaffRate) {
    if (rate.fixed_at || rate.history_locked !== false) return;
    openEditor({type:'rate',rateId:rate.id,employeeId:rate.employee_id??'',from:rate.effective_from,days:STAFF_DAYS.map((_,i)=>rate.inherit_general?undefined:staffRateDay(rate,i+1,dashboard)),inherit:Boolean(rate.inherit_general)});
  }
  function editSpecialRate(rate: StaffSpecialRate) {
    if (rate.fixed_at || rate.history_locked !== false) return;
    openEditor({type:'special',rateId:rate.id,employeeId:rate.employee_id??'',day:rate.work_date,reason:rate.reason,mode:rate.mode,value:Number(rate.value)});
  }
  function rateActions(rate: StaffRate | StaffSpecialRate, special: boolean) {
    const fixed = Boolean(rate.fixed_at);
    const locked = fixed || rate.history_locked !== false;
    const reason = fixed ? 'Tarifa fijada. No se puede modificar ni eliminar.' : locked ? 'Historial protegido. No se puede modificar ni eliminar.' : undefined;
    return <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button type="button" className={actionClass} disabled={busy||dataUnavailable||fixed} title={fixed?'Tarifa fijada':'Fijar tarifa'} aria-label={fixed?'Tarifa fijada':'Fijar tarifa'} onClick={()=>requestNavigation(()=>setRateToFix({id:rate.id,special,label:rate.employee_id?nameFor(rate.employee_id):'General',date:'work_date' in rate?rate.work_date:rate.effective_from}))}><Lock size={14}/>{fixed?'Fijada':'Fijar'}</button>
      <button type="button" className={actionClass} disabled={busy||dataUnavailable||locked} title={reason??'Editar tarifa'} aria-label="Editar tarifa" onClick={()=>requestNavigation(()=>special?editSpecialRate(rate as StaffSpecialRate):editRate(rate as StaffRate))}><Pencil size={14}/></button>
      <button type="button" className={actionClass+' !text-red-700'} disabled={busy||dataUnavailable||locked} title={reason??'Eliminar tarifa'} aria-label="Eliminar tarifa" onClick={()=>requestNavigation(()=>setRateToDelete({id:rate.id,special,label:rate.employee_id?nameFor(rate.employee_id):'General'}))}><Trash2 size={14}/></button>
      {!fixed && locked ? <span className="text-[10px] text-neutral-500">Protegida</span>:null}
    </div>;
  }
  function newPayroll(employeeId = '') {
    openEditor({ type: 'payroll', employeeId, from, to, notes: '' });
  }
  function newPayment(payroll?: StaffPayroll) {
    openEditor({
      type: 'payment', employeeId: payroll?.employee_id ?? '', payrollId: payroll?.id ?? null,
      amount: undefined, day: today, notes: '', requestKey: crypto.randomUUID(),
    });
  }
  function newAllocation(payroll: StaffPayroll) {
    const available = dashboard.payments.find((payment) =>
      payment.employee_id === payroll.employee_id && payment.payment_kind === 'advance'
      && getUnallocatedAdvance(payment.id, dashboard) > 0);
    openEditor({ type: 'apply', employeeId: payroll.employee_id, payrollId: payroll.id,
      advanceId: available?.id ?? '', requestKey: crypto.randomUUID() });
  }

  const weeklyEntries = () => Object.entries(weeklyDraft).map(([key,kind]) => {
    const separator = key.lastIndexOf(':');
    const id = key.slice(0, separator);
    const day = key.slice(separator+1);
    const expected = dashboard.attendance.find(a => a.employee_id === id && a.work_date === day);
    return { employee_id:id, day, kind, expected_id:expected?.id ?? null };
  });
  async function confirmChanges() {
    const operation = confirmOperation;
    if (actionInFlight.current || dataUnavailable) return;
    if (operation === 'week') {
      const changes = weeklyEntries();
      if (!changes.length) return;
      if (await runAction(async () => {
        await saveStaffWeek(changes);
        setWeeklyDraft({});
      }, `${changes.length} asistencias guardadas. Quedan pendientes de aprobación.`)) setConfirmOperation(null);
    } else if (operation === 'approve') {
      const ids = [...approvalIds];
      if (!ids.length) return;
      const missing=dashboard.attendance.find(item=>ids.includes(item.id) && item.attendance_kind==='present' && !effectiveStaffRate(dashboard.rates,item.employee_id,item.work_date));
      if(missing){
        toast.error(`${nameFor(missing.employee_id)}: configurá una tarifa vigente para el ${dayLabel(missing.work_date)}.`);
        return;
      }
      if (await runAction(() => approveStaffWeek(ids), `${ids.length} asistencias aprobadas.`)) { setApprovalIds([]); setConfirmOperation(null); }
    } else if (operation === 'batch') {
      const ids = [...batchIds];
      if (!ids.length) return;
      if (await runAction(() => createStaffPayrollBatch(ids,from,to),
        `${ids.length} liquidaciones generadas correctamente.`)) { setBatchIds([]); setConfirmOperation(null); }
    }
  }

  async function saveEditor() {
    if (!editor) return;
    // Evitar reabrir asistencias sin modificaciones.
    if (editor.type === 'attendance' && editor.locked
      && JSON.stringify(editor) === editorInitial) {
      setEditor(null);
      return;
    }
    const draft = editor;
    await runAction(async () => {
      switch (draft.type) {
        case 'rate':
          if (!draft.from || (!draft.inherit && (draft.days.length!==7 || draft.days.some(v=>!validStaffMoney(v))))) throw Error('Completá la vigencia y las siete tarifas.');
          return draft.rateId ? changeStaffDailyRate(draft.rateId,draft.from,draft.days,draft.inherit) : addStaffDailyRate(draft.employeeId||null,draft.from,draft.days,draft.inherit);
        case 'special':
          if(!draft.day||draft.reason.trim().length<2||draft.reason.trim().length>200||!validStaffMoney(draft.value,draft.mode!=='multiplier')) throw Error('Completá fecha, motivo e importe válido (hasta dos decimales).');
          if(draft.value>staffSpecialLimit(draft.mode)) throw Error('La tarifa especial supera el rango permitido.');
          return draft.rateId ? changeStaffSpecialRate(draft.rateId,draft.day,draft.reason,draft.mode,draft.value) : addStaffSpecialRate(draft.employeeId||null,draft.day,draft.reason,draft.mode,draft.value);
        case 'attendance':
          if (!draft.employeeId || !draft.day) throw Error('Seleccioná empleado y fecha.');
          if (draft.day > argentinaDay()) throw Error('No se puede registrar una asistencia posterior a hoy.');
          if (draft.previouslyApproved && draft.reason.trim().length < 5) throw Error('Ingresá un motivo de corrección.');
          return saveStaffAttendance(draft.employeeId, draft.day, draft.kind, draft.notes, draft.reason);
        case 'payroll':
          if (!draft.employeeId || !draft.from || !draft.to || draft.to < draft.from) throw Error('Ingresá un período válido.');
          if (draft.to > argentinaDay()) throw Error('El período de liquidación no puede terminar después de hoy.');
          return createStaffPayroll(draft.employeeId, draft.from, draft.to, draft.notes);
        case 'payment': {
          const amount = draft.payrollId ? resolveStaffAmount(draft.amountMode??'manual',staffAmountLimit(draft.payrollId,dashboard),draft.amount,draft.percent) : draft.amount;
          if (!draft.employeeId || !draft.day || !validStaffMoney(amount,false)) throw Error('Completá empleado, fecha e importe válido dentro del saldo.');
          if (draft.day > argentinaDay()) throw Error('No se puede registrar un pago con fecha futura.');
          return recordStaffPayment(draft.employeeId, draft.payrollId, amount, draft.day,
            draft.payrollId ? 'payroll' : 'advance', draft.notes, draft.requestKey);
        }
        case 'apply': {
          const amount=resolveStaffAmount('full',staffAmountLimit(draft.payrollId,dashboard,draft.advanceId));
          if (!draft.advanceId || amount===undefined) throw Error('Seleccioná anticipo e importe válido dentro del saldo disponible.');
          return applyStaffAdvance(draft.advanceId, draft.payrollId, amount, draft.requestKey);
        }
        case 'reverse':
          if (draft.reason.trim().length < 5) throw Error('Ingresá un motivo de reversión.');
          return draft.kind === 'payment'
            ? reverseStaffPayment(draft.id, draft.reason)
            : reverseStaffAllocation(draft.id, draft.reason);
      }
    }, 'Cambios guardados correctamente.');
  }

  const rateColumns:StaffColumn<StaffRate>[]=[
    {id:'scope',title:'Alcance',value:r=>r.employee_id?nameFor(r.employee_id):'General',render:r=>r.employee_id?<StaffEmployeeName name={nameFor(r.employee_id)}/>: 'General'},
    {id:'date',title:'Vigente desde',value:r=>r.effective_from,render:r=>dayLabel(r.effective_from)},
    ...STAFF_DAYS.map((day,index):StaffColumn<StaffRate>=>({id:'d'+index,title:day.slice(0,3),numeric:true,value:r=>r.inherit_general?null:staffRateDay(r,index+1,dashboard),render:r=>r.inherit_general?'—':money(staffRateDay(r,index+1,dashboard))})),
    {id:'status',title:'Estado',value:r=>r.effective_from>today?'Programada':dashboard.rates.some(x=>x.employee_id===r.employee_id&&x.effective_from>r.effective_from&&x.effective_from<=today)?'Histórica':'Vigente',render:r=>r.inherit_general?'Hereda general':r.effective_from>today?'Programada':dashboard.rates.some(x=>x.employee_id===r.employee_id&&x.effective_from>r.effective_from&&x.effective_from<=today)?'Histórica':'Vigente'},
    {id:'action',title:'Acciones',render:r=>rateActions(r,false)},
  ];
  const specialColumns:StaffColumn<StaffSpecialRate>[]=[
    {id:'date',title:'Fecha',value:r=>r.work_date,render:r=>dayLabel(r.work_date)},
    {id:'scope',title:'Alcance',value:r=>r.employee_id?nameFor(r.employee_id):'General',render:r=>r.employee_id?<StaffEmployeeName name={nameFor(r.employee_id)}/>: 'General'},
    {id:'reason',title:'Motivo',value:r=>r.reason,render:r=>r.reason},
    {id:'value',title:'Excepción',value:r=>r.value,render:r=>r.mode==='fixed'?money(r.value):r.mode==='percent'?'+'+r.value+'%':'×'+r.value},
    {id:'action',title:'Acciones',render:r=>rateActions(r,true)},
  ];
  const employeeColumns: StaffColumn<StaffEmployee>[] = [
    { id: 'name', title: 'Empleado', value: (row) => row.full_name,
      render: (row) => <StaffEmployeeName name={row.full_name}/> },
    { id: 'active', title: 'Estado', value: (row) => row.active ? 1 : 0,
      render: (row) => <span className={'rounded-full px-2 py-1 text-[11px] ' +
        (row.active ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-500')}>
        {row.active ? 'Activo' : 'Inactivo'}</span> },
    { id:'rate',title:'Tarifa vigente',value:row=>latestRates.get(row.id)?(latestRates.get(row.id)!.employee_id?'Particular':'General'):'Sin tarifa',render:row=>latestRates.get(row.id)?(latestRates.get(row.id)!.employee_id?'Particular':'General'):'Sin tarifa' },
    { id: 'action', title: 'Acción', render: (row) => <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className={actionClass} disabled={!row.active} onClick={() => requestNavigation(()=>{setTab('rates');setRateView('individual');newRate(row.id);})}>Tarifas</button>
    </div> },
  ];

  const payrollColumns: StaffColumn<StaffPayroll>[] = [
    { id: 'period', title: 'Período', value: (row) => row.period_from,
      render: (row) => dayLabel(row.period_from) + ' – ' + dayLabel(row.period_to) },
    { id: 'employee', title: 'Empleado', value: (row) => nameFor(row.employee_id), render: (row) => <StaffEmployeeName name={nameFor(row.employee_id)}/> },
    { id: 'gross', title: 'Devengado', numeric: true, value: (row) => getPayrollBalance(row.id, dashboard).gross,
      render: (row) => money(getPayrollBalance(row.id, dashboard).gross) },
    { id: 'paid', title: 'Pagado / anticipos', numeric: true, value: (row) => {
      const b = getPayrollBalance(row.id, dashboard); return b.paid + b.applied;
    }, render: (row) => {
      const b = getPayrollBalance(row.id, dashboard); return money(b.paid + b.applied);
    } },
    { id: 'pending', title: 'Saldo', numeric: true, value: (row) => getPayrollBalance(row.id, dashboard).pending,
      render: (row) => <span className="font-medium text-neutral-900">{money(getPayrollBalance(row.id, dashboard).pending)}</span> },
    { id: 'action', title: 'Acción', render: (row) => {
      const due = getPayrollBalance(row.id, dashboard).pending;
      const advanceAvailable = dashboard.payments.some((payment) =>
        payment.employee_id === row.employee_id && payment.payment_kind === 'advance'
        && getUnallocatedAdvance(payment.id, dashboard) > 0);
      return <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={actionClass} disabled={due <= 0} onClick={() => newPayment(row)}>Pagar</button>
        <button type="button" className={actionClass} disabled={due <= 0 || !advanceAvailable}
          onClick={() => newAllocation(row)}>Aplicar anticipo</button>
        <button type="button" className={actionClass} disabled={busy}
          onClick={() => void showReceipt(row)}>Comprobante</button>
      </div>;
    } },
  ];

  const paymentColumns: StaffColumn<StaffPayment>[] = [
    { id: 'date', title: 'Fecha', value: (row) => row.paid_on, render: (row) => dayLabel(row.paid_on) },
    { id: 'employee', title: 'Empleado', value: (row) => nameFor(row.employee_id), render: (row) => <StaffEmployeeName name={nameFor(row.employee_id)}/> },
    { id: 'type', title: 'Tipo', value: (row) => row.payment_kind,
      render: (row) => row.payment_kind === 'advance' ? 'Anticipo' : 'Pago de liquidación' },
    { id: 'amount', title: 'Importe', numeric: true, value: (row) => Number(row.amount),
      render: (row) => money(Number(row.amount)) },
    { id: 'status', title: 'Estado', value: (row) => row.reversed_at ? 'reversed' : 'active',
      render: (row) => row.reversed_at ? 'Revertido' :
        row.payment_kind === 'advance' ? 'Disponible ' + money(getUnallocatedAdvance(row.id, dashboard)) : 'Registrado' },
    { id: 'action', title: 'Acción', render: (row) => row.reversed_at ? '—' :
      <Button type="button" variant="secondary" size="sm" className={staffButtonSecondary} disabled={busy || dataUnavailable} onClick={() =>
        openEditor({ type: 'reverse', kind: 'payment', id: row.id, reason: '' })}><RotateCcw size={13}/>Revertir</Button> },
  ];

  const allocationColumns: StaffColumn<StaffAdvanceAllocation>[] = [
    { id: 'employee', title: 'Empleado', value: (row) =>
      nameFor(dashboard.payrolls.find((p) => p.id === row.payroll_id)?.employee_id ?? ''),
      render: (row) => <StaffEmployeeName name={nameFor(dashboard.payrolls.find((p) => p.id === row.payroll_id)?.employee_id ?? '')}/> },
    { id: 'period', title: 'Liquidación', value: (row) => dashboard.payrolls.find((p) => p.id === row.payroll_id)?.period_from ?? '',
      render: (row) => {
        const p = dashboard.payrolls.find((item) => item.id === row.payroll_id);
        return p ? dayLabel(p.period_from) + ' – ' + dayLabel(p.period_to) : '—';
      } },
    { id: 'amount', title: 'Anticipo aplicado', numeric: true, value: (row) => Number(row.amount),
      render: (row) => money(Number(row.amount)) },
    { id: 'status', title: 'Estado', value: (row) => row.reversed_at ? 'reversed' : 'active',
      render: (row) => row.reversed_at ? 'Revertido' : 'Aplicado' },
    { id: 'action', title: 'Acción', render: (row) => row.reversed_at ? '—' :
      <Button type="button" variant="secondary" size="sm" className={staffButtonSecondary} disabled={busy || dataUnavailable} onClick={() =>
        openEditor({ type: 'reverse', kind: 'allocation', id: row.id, reason: '' })}><RotateCcw size={13}/>Revertir</Button> },
  ];

  const weeklyChangeList = weeklyEntries();

  const pendingApproval = pendingHistory.filter(item => employeesById.get(item.employee_id)?.active === true).length;
  const historicalPending = pendingHistory.filter(item=>eligible(item.employee_id)
    && item.work_date < attendanceWeek(weekAnchor)[0].day);
  const pendingBalance = dashboard.payrolls.reduce((total, row) => total + getPayrollBalance(row.id, dashboard).pending, 0);
  const unallocated = dashboard.payments.reduce((total, pay) =>
    total + (pay.payment_kind === 'advance' ? getUnallocatedAdvance(pay.id, dashboard) : 0), 0);

  return (
    <div className="min-w-0 space-y-5 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-[28px] font-semibold tracking-[-.045em] text-neutral-950 sm:text-[34px]">Pago a empleados</h1></div>
        <Button type="button" variant="secondary" size="sm" className={staffButtonSecondary}
          onClick={discardAndRefresh} disabled={refreshing || busy} title="Actualizar información">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''}/> Actualizar
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 border-b border-neutral-200 pb-4 sm:grid-cols-4">
        {([
          ['Empleados activos', activeEmployees.length.toString()],
          ['Pendientes de aprobar', pendingLoading ? '…' : pendingError ? 'No disponible' : pendingApproval.toString()],
          ['Saldo a pagar', money(pendingBalance)],
          ['Anticipos disponibles', money(unallocated)],
        ] as const).map(([label, value]) => (
          <div key={label}><p className="text-[11px] text-neutral-500">{label}</p>
            <p className="mt-1 text-[18px] font-semibold tabular-nums text-neutral-950">{value}</p></div>
        ))}
      </div>

      <div role="tablist" aria-label="Secciones de pago a empleados"
        className={staffTabListClass}>
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id}
            onClick={() => requestNavigation(() => { setWeeklyDraft({}); setEditor(null); setTab(id); })}
            className={staffTabClass(tab === id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap gap-3">
          <div className="min-w-[180px] flex-1 sm:max-w-[290px]">
            <span className="mb-1 block text-[11px] text-neutral-500">Buscar empleado</span>
            <Input aria-label="Buscar empleado" value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre"
              className="!h-10 !rounded-[11px] !border-neutral-200 !bg-white !text-[13px] !text-neutral-900 !placeholder:text-neutral-400"/>
          </div>
          <div className="min-w-[180px] flex-1 sm:max-w-[270px]">
            <span className="mb-1 block text-[11px] text-neutral-500">Personal</span>
            <Select aria-label="Filtrar personal" variant="light" value={employeeFilter}
              options={[{ value: 'all', label: 'Todos los empleados' }, ...activeEmployees.map((e) => ({ value: e.id, label: e.full_name }))]}
              onValueChange={setEmployeeFilter} className="!rounded-[11px]"/>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === 'employees' ? <Button variant="dark" asChild href={ROUTES.adminUsuarios} className={staffButtonPrimary}>
            Gestionar personal
          </Button> : null}
          {tab === 'attendance' ? <Button variant="dark" type="button" className={staffButtonPrimary}
            onClick={() => requestNavigation(() => { setWeeklyDraft({}); editAttendance(); })}>
            <Plus size={14} className="mr-1 inline"/>Asistencia
          </Button> : null}
          {tab === 'payrolls' ? <Button variant="dark" type="button" className={staffButtonPrimary} onClick={() => newPayroll()}>
            <Wallet size={14} className="mr-1 inline"/>Liquidar
          </Button> : null}
          {tab === 'payments' ? <Button variant="dark" type="button" className={staffButtonPrimary} onClick={() => newPayment()}>
            <CreditCard size={14} className="mr-1 inline"/>Anticipo
          </Button> : null}
        </div>
      </div>

      {error ? <div role="alert" className="rounded-[12px] border border-red-200 bg-red-50 p-4 text-[13px] text-red-700">
        {error}. Revisá que estés conectado a Supabase <strong className="font-semibold">central-burguer-dev</strong> y que la migración del módulo esté aplicada.
      </div> : null}

      {initialLoading ? <TableLoading/> : null}
      <div className={tab === 'employees' && !initialLoading && !loadFailed ? '' : 'hidden'}>
        <StaffTable loading={refreshing} rows={displayedEmployees} columns={employeeColumns} getId={rowId}
          initialSort="name" emptyMessage="No hay empleados activos que coincidan con los filtros."/>
      </div>
      <div className={tab === 'rates' && !initialLoading && !loadFailed ? 'space-y-4' : 'hidden'}>
        <div className="flex flex-wrap justify-between gap-3">
          <div role="group" aria-label="Tipos de tarifa" className={staffTabListClass}>
            {([['general','General'],['individual','Particulares'],['special','Fechas especiales'],['history','Historial']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={rateView===id} className={staffTabClass(rateView===id)} onClick={()=>setRateView(id)}>{label}</button>)}
          </div>
          <Button type="button" variant="dark" className={staffButtonPrimary} disabled={busy||dataUnavailable} onClick={()=>rateView==='special'?openEditor({type:'special',employeeId:'',day:today,reason:'',mode:'multiplier',value:2}):newRate(rateView==='individual'?(employeeFilter==='all'?dashboard.employees.find(e=>e.active)?.id??'':employeeFilter):'')}><Plus size={14}/> {rateView==='special'?'Fecha especial':'Nueva tarifa'}</Button>
        </div>
        {rateView==='special'?<StaffTable rows={(dashboard.special_rates??[]).filter(r=>!r.employee_id||eligible(r.employee_id))} columns={specialColumns} getId={rowId} loading={refreshing} initialSort="date"/>:
          <StaffTable rows={dashboard.rates.filter(r=>(rateView==='history'||(rateView==='general'?!r.employee_id:!!r.employee_id))&&(!r.employee_id||eligible(r.employee_id)))} columns={rateColumns} getId={rowId} loading={refreshing} initialSort="date"/>}
      </div>
      <div className={tab === 'attendance' && !initialLoading && !loadFailed ? '' : 'hidden'}>
        <WeeklyAttendanceGrid employees={displayedEmployees}
          rateContext={dashboard} attendance={dashboard.attendance} lines={dashboard.lines} payrolls={dashboard.payrolls}
          today={today} weekAnchor={weekAnchor}
          onWeekChange={date=>setWeekAnchor(date)}
          draft={weeklyDraft} onDraft={setWeeklyDraft} busy={busy || dataUnavailable} loading={refreshing}
          historicalPending={historicalPending} pendingUnavailable={pendingLoading || pendingError}
          onSave={()=>setConfirmOperation('week')}
          onApproveAll={ids=>{setApprovalIds(ids);setConfirmOperation('approve');}}
          onApprove={id=>{
            if (Object.keys(weeklyDraft).length) {
              toast.warning('Guardá o descartá los cambios de la semana antes de aprobar.');
              return;
            }
            const record=dashboard.attendance.find(item=>item.id===id);
            if(record?.attendance_kind==='present' && !effectiveStaffRate(dashboard.rates,record.employee_id,record.work_date)){
              toast.error(`${nameFor(record.employee_id)}: configurá una tarifa vigente para el ${dayLabel(record.work_date)}.`);
              return;
            }
            void runAction(()=>approveStaffAttendance(id),'Asistencia aprobada.');
          }}
          onCorrect={row=>requestNavigation(()=>{setWeeklyDraft({});editAttendance(row);})}/>
      </div>
      <div className={tab === 'payrolls' && !initialLoading && !loadFailed ? 'space-y-4' : 'hidden'}>
        <PayrollBatchReview data={dashboard} from={from} to={to}
          onFrom={setFrom} onTo={setTo} today={today} busy={busy || dataUnavailable} loading={refreshing}
          employees={displayedEmployees.map(e=>e.id)}
          onBatch={ids=>{setBatchIds(ids);setConfirmOperation('batch');}}/>
        <StaffTable loading={refreshing} rows={displayedPayrolls} columns={payrollColumns} getId={rowId}
          initialSort="period" emptyMessage="Todavía no hay liquidaciones. Primero aprobá asistencias."/>
      </div>
      <div className={tab === 'payments' && !initialLoading && !loadFailed ? 'space-y-4' : 'hidden'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Filtros de movimientos de pagos" className={staffTabListClass}>
            {([
              ['all','Todos'],
              ['advance','Anticipos'],
              ['payroll','Pagos de liquidación'],
            ] as const).map(([value,label])=>
              <button key={value} type="button" aria-pressed={paymentView===value}
                onClick={()=>setPaymentView(value)}
                className={staffTabClass(paymentView === value)}>
                {label}
              </button>)}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[12px] text-neutral-500">
              {displayedPayments.length} movimientos · Total entregado:
              <span className="ml-1 font-semibold tabular-nums text-neutral-900">
                {money(displayedPayments.filter(p=>!p.reversed_at).reduce((total,p)=>total+Number(p.amount),0))}
              </span>
            </p>
            <Button variant="secondary" size="sm" className={staffButtonExport}
              disabled={!displayedPayments.length} onClick={exportMovements} title="Exportar movimientos filtrados a Excel">
              <Download size={14}/>Exportar Excel
            </Button>
          </div>
        </div>
        <StaffTable loading={refreshing} rows={displayedPayments} columns={paymentColumns} getId={rowId}
          initialSort="date" emptyMessage="Todavía no hay pagos ni anticipos registrados."/>
        <h2 className="text-[14px] font-semibold text-neutral-800">Anticipos aplicados a liquidaciones</h2>
        <StaffTable loading={refreshing} rows={displayedAllocations} columns={allocationColumns} getId={rowId}
          initialSort="period" emptyMessage="No hay anticipos aplicados."/>
      </div>

      <p className="text-[11px] text-neutral-500">Versión de desarrollo: las tarifas aplican por jornada completa y día de semana. Feriados especiales, horarios parciales y automatizaciones no están habilitados.</p>

      <ConfirmDialog open={Boolean(rateToFix)} theme="light" title="Fijar tarifa" confirmLabel="Confirmar tarifa" isLoading={busy}
        description={rateToFix ? `Vas a fijar la tarifa de ${rateToFix.label} (${rateToFix.special?'fecha':'vigente desde'} ${dayLabel(rateToFix.date)}). Una vez confirmada, no podrá editarse ni eliminarse, aunque todavía no se haya utilizado. Esta acción es irreversible. Para cambiar los importes de una tarifa habitual, deberás crear una nueva con otra fecha de vigencia. ¿Estás seguro de continuar?` : ''}
        onCancel={()=>{if(!busy)setRateToFix(null);}} onConfirm={async()=>{const item=rateToFix;if(!item)return;await runAction(async()=>{await fixStaffRate(item.id,item.special);setRateToFix(null);},'Tarifa fijada correctamente.');}}/>
      <ConfirmDialog open={Boolean(rateToDelete)} theme="light" tone="danger" title="Eliminar tarifa" confirmLabel="Eliminar" isLoading={busy}
        description={rateToDelete ? `Se eliminará la tarifa de ${rateToDelete.label}. Solo se permite si no tiene historial protegido. Esta acción no se puede deshacer.` : ''}
        onCancel={()=>{if(!busy)setRateToDelete(null);}} onConfirm={async()=>{const item=rateToDelete;if(!item)return;await runAction(async()=>{await deleteStaffRate(item.id,item.special);setRateToDelete(null);},'Tarifa eliminada correctamente.');}}/>
      <AttendanceSaveConfirmModal open={confirmOperation==='week'}
        changes={weeklyChangeList} nameFor={nameFor} busy={busy}
        onConfirm={()=>void confirmChanges()}
        onClose={()=>{if(!busy)setConfirmOperation(null);}}/>
      <ConfirmDialog open={confirmOperation==='approve' || confirmOperation==='batch'}
        title={confirmOperation==='approve'?'Aprobar asistencias':'Confirmar liquidaciones'}
        theme="light" isLoading={busy}
        confirmLabel={confirmOperation==='approve'?'Aprobar registros':'Generar liquidaciones'}
        description={confirmOperation==='approve'
          ? `Vas a aprobar ${approvalIds.length} asistencias en una sola operación. Sus importes quedarán fijados según la tarifa vigente en cada día.`
          : `Vas a generar ${batchIds.length} liquidaciones del ${dayLabel(from)} al ${dayLabel(to)}. Esta operación fija los importes históricos y no puede deshacerse desde la interfaz.`}
        onConfirm={confirmChanges} onCancel={()=>{if(!busy)setConfirmOperation(null);}}/>
      {receipt ? <PayrollReceiptModal payroll={receipt.payroll} dashboard={receipt.data}
        employeeName={receipt.data.employees.find(e=>e.id===receipt.payroll.employee_id)?.full_name ?? 'Empleado'}
        onClose={()=>setReceipt(null)} /> : null}
      {editor ? <StaffEditorModal draft={editor} onChange={setEditor} onClose={closeEditor}
        onSave={() => void saveEditor()} busy={busy} dashboard={dashboard}/> : null}
    </div>
  );
}

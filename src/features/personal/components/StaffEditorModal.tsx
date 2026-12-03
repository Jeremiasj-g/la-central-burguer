'use client';

import { Button } from '@/shared/components/ui/Button';
import { staffButtonAccent, staffButtonSecondary } from './staff-button.styles';
import { DatePickerField } from '@/shared/components/ui/DatePickerField';
import { Modal } from '@/shared/components/ui/Modal';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import { STAFF_DAYS, STAFF_MAX_AMOUNT, staffSpecialLimit, type StaffSpecialRate } from '../types/staff-payroll.types';
import { Textarea } from '@/shared/components/ui/Textarea';
import type { StaffDashboard, StaffAttendanceKind } from '../types/staff-payroll.types';
import { getUnallocatedAdvance, getPayrollBalance, staffAmountLimit, resolveStaffAmount, type StaffAmountMode } from '../types/staff-payroll.types';
import { formatCurrency } from '@/shared/utils/format.utils';

type AmountChoice = { amountMode?: StaffAmountMode; percent?: number };

export type StaffEditor =
  | { type: 'rate'; rateId?: string; employeeId: string; from: string; days: (number|undefined)[]; inherit: boolean }
  | { type:'special'; rateId?: string; employeeId:string; day:string; reason:string; mode:StaffSpecialRate['mode']; value:number|undefined }
  | { type: 'attendance'; employeeId: string; day: string; kind: StaffAttendanceKind; notes: string; reason: string; previouslyApproved: boolean; locked: boolean }
  | { type: 'payroll'; employeeId: string; from: string; to: string; notes: string }
  | ({ type: 'payment'; employeeId: string; payrollId: string | null; amount: number | undefined; day: string; notes: string; requestKey: string } & AmountChoice)
  | { type: 'apply'; payrollId: string; employeeId: string; advanceId: string; requestKey: string }
  | { type: 'reverse'; id: string; kind: 'payment' | 'allocation'; reason: string };

const controlClass = '!h-10 !rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] !px-3 !text-[13px] !font-normal !text-neutral-900 !shadow-none !placeholder:text-neutral-400';
const labelClass = 'mb-1.5 block text-[11px] font-medium text-neutral-600';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className={labelClass}>{label}</span>{children}</label>;
}

function AmountField({ label, limit, draft, onChange, busy }: {
  label: string; limit: number; draft: AmountChoice & { amount: number | undefined };
  onChange: (choice: AmountChoice & { amount: number | undefined }) => void; busy: boolean;
}) {
  const mode = draft.amountMode ?? 'manual';
  const resolved = resolveStaffAmount(mode, limit, draft.amount, draft.percent);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
        <span className="font-medium text-neutral-600">{label}</span>
        <span className="tabular-nums text-neutral-600">Máximo: {formatCurrency(limit)}</span>
      </div>
      <div role="group" aria-label="Modalidad del importe" className="flex flex-wrap gap-1 border-b border-neutral-200">
        {([['full','Monto completo'],['percent','Porcentaje'],['manual','Monto manual']] as const).map(([id,name])=>(
          <button key={id} type="button" aria-pressed={mode===id} disabled={busy}
            onClick={()=>{if(mode!==id)onChange({amountMode:id,percent:undefined,amount:undefined});}}
            className={'border-b-2 px-3 py-2 text-[12px] font-medium transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-central-orange '+(mode===id?'border-central-orange text-neutral-900':'border-transparent text-neutral-500 hover:text-neutral-900')}>
            {name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {mode==='percent' ? <Field label="Porcentaje (%)">
          <NumericInput liveMoneyFormat kind="decimal" min={0.01} max={100} maxDecimals={2} value={draft.percent}
            disabled={busy} onValueChange={percent=>onChange({amountMode:mode,amount:draft.amount,percent})} className={controlClass} placeholder="Ej.: 50"/>
        </Field>:null}
        <div className={mode==='percent'?'':'col-span-2'}>
          {mode==='manual' ? <NumericInput liveMoneyFormat aria-label={label} kind="money" min={0.01} max={limit} value={draft.amount}
            disabled={busy} onValueChange={amount=>onChange({amountMode:mode,amount,percent:draft.percent})} className={controlClass} placeholder="Ej.: $2.500,00"/>
            : <Field label="Importe calculado"><output className="flex h-10 items-center rounded-[11px] border border-neutral-200 bg-[#f7f7f9] px-3 text-[13px] tabular-nums text-neutral-900" aria-live="polite">{resolved===undefined?'—':formatCurrency(resolved)}</output></Field>}
        </div>
      </div>
      {mode==='manual' && draft.amount!==undefined && resolved===undefined ? <p role="alert" className="text-[11px] text-red-700">Ingresá un importe positivo que no supere el máximo.</p>:null}
    </div>
  );
}

export function StaffEditorModal({
  draft, onChange, onClose, onSave, busy, dashboard,
}: {
  draft: StaffEditor;
  onChange: (next: StaffEditor) => void;
  onClose: () => void;
  onSave: () => void;
  busy: boolean;
  dashboard: StaffDashboard;
}) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const employees = dashboard.employees.filter((employee) => employee.active || draft.type === 'payroll' || (draft.type === 'payment' && Boolean(draft.payrollId)))
    .map((employee) => ({ value: employee.id, label: employee.full_name }));
  const employeeName = (id: string) => dashboard.employees.find((employee) => employee.id === id)?.full_name ?? 'Empleado';
  const advances = dashboard.payments
    .filter((payment) => payment.employee_id === (draft.type === 'apply' ? draft.employeeId : '') && payment.payment_kind === 'advance')
    .filter((payment) => getUnallocatedAdvance(payment.id, dashboard) > 0)
    .map((payment) => ({ value: payment.id, label: payment.paid_on + ' · Disponible ' + formatCurrency(getUnallocatedAdvance(payment.id, dashboard)) }));
  const amountLimit = draft.type==='apply' ? staffAmountLimit(draft.payrollId,dashboard,draft.advanceId)
    : draft.type==='payment' && draft.payrollId ? staffAmountLimit(draft.payrollId,dashboard) : undefined;
  const amountInvalid = draft.type==='apply' ? !(amountLimit && amountLimit>0)
    : draft.type==='payment' && amountLimit!==undefined
      && resolveStaffAmount(draft.amountMode??'manual',amountLimit,draft.amount,draft.percent)===undefined;
  const applyPending = draft.type==='apply' ? getPayrollBalance(draft.payrollId,dashboard).pending : 0;
  const applyAvailable = draft.type==='apply' ? getUnallocatedAdvance(draft.advanceId,dashboard) : 0;
  const applyAmount = draft.type==='apply' ? amountLimit??0 : 0;
  const title = {
    rate: draft.type === 'rate' && draft.rateId ? 'Editar tarifa' : 'Nueva tarifa',
    special: draft.type === 'special' && draft.rateId ? 'Editar fecha especial' : 'Nueva fecha especial',
    attendance: 'Registrar asistencia',
    payroll: 'Generar liquidación',
    payment: draft.type === 'payment' && draft.payrollId ? 'Registrar pago' : 'Registrar anticipo',
    apply: 'Aplicar anticipo',
    reverse: 'Revertir movimiento',
  }[draft.type];

  const employeeSelector = (id: string, change: (value: string) => void, disabled = false) => (
    <Field label="Empleado">
      <Select variant="light" value={id || undefined} placeholder="Seleccionar empleado"
        options={employees} onValueChange={change} disabled={disabled} className="!rounded-[11px] !border-neutral-200 !bg-[#f7f7f9]" />
    </Field>
  );

  return (
    <Modal open title={title} theme="light" onClose={()=>{if(!busy)onClose();}} size="md"
      footer={
        <div className="flex flex-wrap justify-end gap-2 border-t border-neutral-100 px-3.5 py-3.5 sm:px-5 sm:py-4">
          <Button variant="secondary" size="sm" className={staffButtonSecondary} type="button" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button variant={draft.type === 'reverse' ? 'danger' : 'primary'} size="sm" className={staffButtonAccent} type="submit" form="staff-editor" disabled={busy || amountInvalid}>
            {busy ? 'Guardando…' : draft.type === 'reverse' ? 'Confirmar reversión' : draft.type === 'apply' ? 'Aplicar anticipo' : 'Guardar'}
          </Button>
        </div>
      }>
      <form id="staff-editor" onSubmit={(event) => { event.preventDefault(); onSave(); }} className="space-y-4">
        {draft.type === 'rate' ? (
          <>
            <Field label="Aplicar a"><Select variant="light" value={draft.employeeId||'all'} options={[{value:'all',label:'Todo el personal'},...employees]} disabled={busy || Boolean(draft.rateId)} onValueChange={value=>onChange({...draft,employeeId:value==='all'?'':value,inherit:false})}/></Field>
            <Field label="Vigente desde"><DatePickerField ariaLabel="Vigente desde" value={draft.from} onChange={from=>onChange({...draft,from})}/></Field>
            {draft.employeeId ? <Field label="Tipo de tarifa"><Select variant="light" value={draft.inherit?'general':'individual'} options={[{value:'individual',label:'Tarifa particular'},{value:'general',label:'Volver a tarifa general'}]} onValueChange={value=>onChange({...draft,inherit:value==='general'})}/></Field>:null}
            {!draft.inherit ? <>
              <Button type="button" variant="secondary" size="sm" className={staffButtonSecondary} disabled={busy||draft.days[0]===undefined} onClick={()=>onChange({...draft,days:Array(7).fill(draft.days[0])})}>Igualar todos los días al lunes</Button>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {STAFF_DAYS.map((label,index)=><Field key={label} label={label}><NumericInput liveMoneyFormat kind="money" min={0} max={STAFF_MAX_AMOUNT} zeroAsEmpty={false} value={draft.days[index]} disabled={busy} onValueChange={value=>onChange({...draft,days:draft.days.map((v,i)=>i===index?value:v)})} className={controlClass} placeholder="Ej.: $10.000,00"/></Field>)}
              </div>
            </>:null}
            <p className="text-[12px] text-neutral-500">Cada cambio crea una nueva versión. No modifica jornadas ya aprobadas.</p>
          </>
        ):null}
        {draft.type==='special' ? <>
          <Field label="Aplicar a"><Select variant="light" value={draft.employeeId||'all'} options={[{value:'all',label:'Todo el personal'},...employees]} disabled={busy || Boolean(draft.rateId)} onValueChange={value=>onChange({...draft,employeeId:value==='all'?'':value})}/></Field>
          <Field label="Fecha"><DatePickerField ariaLabel="Fecha especial" value={draft.day} onChange={day=>onChange({...draft,day})}/></Field>
          <Field label="Motivo"><Input value={draft.reason} maxLength={200} onChange={e=>onChange({...draft,reason:e.target.value})} placeholder="Ej.: Navidad" className={controlClass}/></Field>
          <Field label="Modalidad"><Select variant="light" value={draft.mode} options={[{value:'multiplier',label:'Multiplicador'},{value:'percent',label:'Adicional porcentual'},{value:'fixed',label:'Importe fijo'}]} onValueChange={value=>onChange({...draft,mode:value as StaffSpecialRate['mode'],value:undefined})}/></Field>
          <Field label={draft.mode==='fixed'?'Importe fijo':draft.mode==='percent'?'Adicional (%)':'Multiplicador'}><NumericInput liveMoneyFormat kind={draft.mode==='fixed'?'money':'decimal'} maxDecimals={2} min={draft.mode==='multiplier'?0.01:0} max={staffSpecialLimit(draft.mode)} value={draft.value} onValueChange={value=>onChange({...draft,value})} className={controlClass} placeholder={draft.mode==='multiplier'?'Ej.: 2':draft.mode==='percent'?'Ej.: 50':'Ej.: $25.000,00'}/></Field>
          <p className="text-[12px] text-neutral-500">La excepción individual tiene prioridad sobre la general. No se acumulan ni modifican jornadas aprobadas.</p>
        </>:null}

        {draft.type === 'attendance' ? (
          <>
            {employeeSelector(draft.employeeId, (value) => onChange({ ...draft, employeeId: value }), draft.locked)}
            <Field label="Fecha">
              <DatePickerField ariaLabel="Fecha de asistencia" disabled={draft.locked} maxDate={today} value={draft.day} onChange={(value) => onChange({ ...draft, day: value })}/>
            </Field>
            <Field label="Registro">
              <Select variant="light" value={draft.kind} onValueChange={(value) => onChange({ ...draft, kind: value as StaffAttendanceKind })}
                options={[{ value: 'present', label: 'Presente' }, { value: 'absent', label: 'Ausente' }]}
                className="!rounded-[11px] !border-neutral-200 !bg-[#f7f7f9]"/>
            </Field>
            <Field label="Observaciones">
              <Textarea value={draft.notes} rows={2} className={controlClass + ' !h-auto !py-3'} placeholder="Detalle de la asistencia"
                onChange={(event) => onChange({ ...draft, notes: event.target.value })}/>
            </Field>
            {draft.previouslyApproved ? (
              <Field label="Motivo obligatorio de corrección">
                <Textarea value={draft.reason} required minLength={5} rows={2} placeholder="Motivo de la corrección" className={controlClass + ' !h-auto !py-3'}
                  onChange={(event) => onChange({ ...draft, reason: event.target.value })}/>
              </Field>
            ) : null}
            <p className="text-[12px] text-neutral-500">El registro queda pendiente hasta la aprobación del administrador.</p>
          </>
        ) : null}

        {draft.type === 'payroll' ? (
          <>
            {employeeSelector(draft.employeeId, (value) => onChange({ ...draft, employeeId: value }))}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Desde">
                <DatePickerField ariaLabel="Desde" maxDate={today} value={draft.from} onChange={(value) => onChange({ ...draft, from: value })}/>
              </Field>
              <Field label="Hasta">
                <DatePickerField ariaLabel="Hasta" maxDate={today} value={draft.to} onChange={(value) => onChange({ ...draft, to: value })}/>
              </Field>
            </div>
            <Field label="Observaciones">
              <Textarea rows={2} value={draft.notes} placeholder="Detalle de la liquidación" className={controlClass + ' !h-auto !py-3'}
                onChange={(event) => onChange({ ...draft, notes: event.target.value })}/>
            </Field>
            <p className="text-[12px] text-amber-700">La liquidación fija los importes de las asistencias aprobadas y no se puede editar después. No incluye feriados especiales ni jornadas parciales.</p>
          </>
        ) : null}

        {draft.type === 'payment' ? (
          <>
            {draft.payrollId ? (
              <p className="text-[13px] text-neutral-700">Liquidación de <strong className="font-semibold">{employeeName(draft.employeeId)}</strong></p>
            ) : employeeSelector(draft.employeeId, (value) => onChange({ ...draft, employeeId: value }))}
            {draft.payrollId ? <AmountField label="Importe entregado" limit={amountLimit??0} draft={draft} busy={busy}
              onChange={choice=>onChange({...draft,...choice,requestKey:crypto.randomUUID()})}/>
              : <Field label="Importe entregado">
                <NumericInput liveMoneyFormat kind="money" value={draft.amount} min={0.01} max={STAFF_MAX_AMOUNT} onValueChange={(value) => onChange({ ...draft, amount: value })}
                  className={controlClass} placeholder="Ej.: $2.500,00"/>
              </Field>}
            <Field label="Fecha de pago">
              <DatePickerField ariaLabel="Fecha del pago" maxDate={today} value={draft.day} onChange={(value) => onChange({ ...draft, day: value })}/>
            </Field>
            <Field label="Observaciones">
              <Textarea rows={2} value={draft.notes} placeholder="Detalle del pago" className={controlClass + ' !h-auto !py-3'}
                onChange={(event) => onChange({ ...draft, notes: event.target.value })}/>
            </Field>
            <p className="text-[12px] text-neutral-500">Registrá únicamente dinero efectivamente entregado. No se puede superar el saldo.</p>
          </>
        ) : null}

        {draft.type === 'apply' ? (
          <>
            <p className="text-[13px] text-neutral-700">Aplicar un anticipo disponible de <strong className="font-semibold">{employeeName(draft.employeeId)}</strong> a esta liquidación.</p>
            <Field label="Anticipo">
              <Select variant="light" value={draft.advanceId || undefined} placeholder="Seleccionar anticipo"
                options={advances} disabled={busy} onValueChange={(value) => onChange({ ...draft, advanceId: value, requestKey:crypto.randomUUID() })}
                className="!rounded-[11px] !border-neutral-200 !bg-[#f7f7f9]"/>
            </Field>
            <dl className="space-y-2 text-[13px] text-neutral-600" aria-live="polite">
              <div className="flex justify-between gap-3"><dt>Saldo pendiente</dt><dd className="tabular-nums">{formatCurrency(applyPending)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Anticipo disponible</dt><dd className="tabular-nums">{formatCurrency(applyAvailable)}</dd></div>
              <div className="border-y border-neutral-200 py-3">
                <dt className="text-[11px] font-medium">Importe a aplicar automáticamente</dt>
                <dd className="mt-1 text-lg font-medium tabular-nums text-neutral-900">{formatCurrency(applyAmount)}</dd>
              </div>
              <div className="flex justify-between gap-3"><dt>Saldo restante de liquidación</dt><dd className="font-medium tabular-nums text-neutral-900">{formatCurrency(Math.round((applyPending-applyAmount)*100)/100)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Anticipo restante</dt><dd className="tabular-nums">{formatCurrency(Math.round((applyAvailable-applyAmount)*100)/100)}</dd></div>
            </dl>
            {amountInvalid ? <p role="status" className="text-[12px] text-amber-700">No hay saldo disponible para aplicar este anticipo.</p>:null}
            <p className="text-[12px] text-neutral-500">Aplicar un anticipo descuenta el saldo, pero no registra una nueva salida de dinero.</p>
          </>
        ) : null}

        {draft.type === 'reverse' ? (
          <>
            <p className="text-[13px] text-neutral-600">La operación quedará en el historial como revertida. No se borrarán los registros originales.</p>
            <Field label="Motivo de reversión">
              <Textarea value={draft.reason} required minLength={5} rows={3} placeholder="Motivo de la reversión" className={controlClass + ' !h-auto !py-3'}
                onChange={(event) => onChange({ ...draft, reason: event.target.value })}/>
            </Field>
          </>
        ) : null}
      </form>
    </Modal>
  );
}

'use client';

import { useState, type ReactNode } from 'react';
import { CircleDollarSign, Clock3, History, ReceiptText, ShoppingBag, WalletCards } from 'lucide-react';
import { AnimatedValue } from '@/shared/components/ui/AnimatedValue';
import { Button } from '@/shared/components/ui/Button';
import { FinancialDistributionBar } from '@/shared/components/ui/FinancialDistributionBar';
import { formatCurrency } from '@/shared/utils/format.utils';
import { getRevisions } from '../services/pedidosya.service';
import type { ReportRow, Revision } from '../types/pedidosya.types';
import { roundMoney } from '../utils/pedidosya-finance.utils';

function amount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function money(value: unknown) {
  const n = amount(value);
  return n === null ? '—' : formatCurrency(n);
}
function text(value: string | number | null | undefined) {
  return value == null || value === '' ? '—' : String(value);
}
function eventDate(value: string | number | null | undefined) {
  const raw = text(value);
  // Excel events are imported as local timestamps; do not shift their timezone.
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}${match[4] ? ' · ' + match[4] : ''}` : raw;
}
function duration(value: string | number | null) {
  return value == null || value === '' ? '—' : `${value} min`;
}
function DetailField({ label, value }: {label: string; value: ReactNode}) {
  return <div className="min-w-0"><dt className="text-[11px] text-neutral-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-neutral-900 tabular-nums">{value}</dd></div>;
}
function MoneyRow({label,value,emphasis=false}:{label:string;value:unknown;emphasis?:boolean}) {
  return <div className={`flex min-w-0 items-baseline justify-between gap-4 py-2 ${emphasis?'border-t border-neutral-200 pt-3':''}`}><dt className={emphasis?'font-medium text-neutral-900':'text-neutral-600'}>{label}</dt><dd className={`min-w-0 break-words text-right font-medium tabular-nums ${emphasis?'text-emerald-700':'text-neutral-900'}`}>{money(value)}</dd></div>;
}

export function PedidosYaOrderDetail({order,onClose}:{order:ReportRow;onClose:()=>void}) {
  const [revisions,setRevisions] = useState<Revision[]|null>(null);
  const [historyLoading,setHistoryLoading] = useState(false);
  const [historyError,setHistoryError] = useState('');
  async function history() {
    if(historyLoading) return;
    setHistoryLoading(true);
    setHistoryError('');
    try { setRevisions(await getRevisions(order.id)); }
    catch(e) { setHistoryError(e instanceof Error?e.message:'No se pudo cargar el historial.'); }
    finally { setHistoryLoading(false); }
  }

  const gross=amount(order.gross), net=amount(order.estimated_net);
  const difference=gross!==null&&net!==null?roundMoney(gross-net):null;
  const showDistribution=order.status==='delivered'&&gross!==null&&gross>0&&net!==null&&net>=0&&difference!==null&&difference>=0;
  const details=order.platform_details;
  const events=[['Pedido','ordered_at'],['Aceptado','accepted_at'],['Listo para retiro','ready_at'],['Retirado','picked_at'],['Entregado','delivered_at']] as const;
  const charges=[['Descuento del local',order.store_discount],['Publicidad',order.advertising],['Impuestos',order.taxes],['Comisión PedidosYa',order.commission],['Comisión online',order.online_fee],['Gastos operativos',order.operational_fee],['Otros cargos',order.other_fee]] as const;
  const statusClass=order.status==='delivered'?'bg-emerald-50 text-emerald-700':order.status==='cancelled'?'bg-red-50 text-red-700':'bg-neutral-100 text-neutral-600';

  return (
    <section aria-label={`Detalle del pedido ${order.external_id}`} className="min-w-0 space-y-5 border-t border-neutral-200 bg-[#fafafa] p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="break-words text-xl font-semibold tracking-tight text-neutral-950">Pedido {order.external_id}</h2>
            <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${statusClass}`}>{text(order.status_label)}</span>
          </div>
          <p className="mt-1 break-words text-xs text-neutral-500">{text(order.store)} · {eventDate(order.ordered_on)}</p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cerrar</Button>
      </header>

      <div className="flex items-start gap-3 border-b border-neutral-200 pb-4">
        <ShoppingBag size={17} className="mt-0.5 shrink-0 text-neutral-500" aria-hidden="true"/>
        <div className="min-w-0">
          <h3 className="text-xs font-medium text-neutral-500">Artículos del pedido</h3>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-neutral-900">{order.raw_description||'Sin artículos informados.'}</p>
        </div>
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label="Balance del pedido" className="relative min-w-0 overflow-hidden rounded-[24px] bg-[#191b20] p-5 text-white shadow-soft sm:p-6">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-60 w-60 rounded-full bg-central-orange/10 blur-[60px]"/>
          <div className="relative flex items-center justify-between gap-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[.14em] text-white/60">Balance del pedido</h3>
            <CircleDollarSign size={23} className="shrink-0 text-white/70" aria-hidden="true"/>
          </div>
          <div className="relative mt-5">
            <p className="text-xs font-medium text-white/65">Ingreso neto estimado</p>
            <p className="mt-2 break-words text-[clamp(2rem,4vw,3.15rem)] font-semibold leading-none tracking-[-.05em] text-[#c7f0d7] tabular-nums">{net===null?'—':<AnimatedValue value={net} formatter={formatCurrency}/>}</p>
          </div>
          <dl className="relative mt-5 space-y-3 border-t border-white/10 pt-4 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-white/65">Total parcial</dt><dd className="break-words text-right font-medium tabular-nums">{money(gross)}</dd></div>
            {showDistribution&&<div className="flex justify-between gap-3"><dt className="text-white/65">Deducciones y ajustes netos</dt><dd className="break-words text-right font-medium tabular-nums">{money(difference)}</dd></div>}
          </dl>
          {showDistribution&&<div className="relative mt-5"><FinancialDistributionBar total={gross} segments={[{key:'net',label:'Ingreso neto',amount:net,color:'#c7f0d7'},{key:'deductions',label:'Deducciones y ajustes',amount:difference,color:'#EC0050'}]} formatAmount={formatCurrency}/></div>}
          <p className="relative mt-4 text-[11px] leading-relaxed text-white/60">Ingreso estimado del reporte; no descuenta costos de elaboración ni confirma acreditación bancaria.</p>
        </section>

        <section aria-label="Detalle de deducciones" className="min-w-0 rounded-[18px] border border-neutral-200 bg-white p-4 sm:p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-900"><ReceiptText size={17} className="text-neutral-500" aria-hidden="true"/>Detalle de deducciones</h3>
          <dl className="mt-2 divide-y divide-neutral-100 text-sm">{charges.map(([label,value])=><MoneyRow key={label} label={label} value={value}/>)}</dl>
        </section>
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label="Cobros y modalidad" className="min-w-0 rounded-[18px] border border-neutral-200 bg-white p-4 sm:p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-900"><WalletCards size={17} className="text-neutral-500" aria-hidden="true"/>Cobros y modalidad</h3>
          {details&&<dl className="mt-4 grid grid-cols-2 gap-4 border-b border-neutral-100 pb-4"><DetailField label="Forma de pago" value={text(details.payment_method)}/><DetailField label="Tipo de entrega" value={text(details.delivery_type)}/></dl>}
          <dl className="mt-2 text-sm"><MoneyRow label="Importe de pago" value={order.payout}/><MoneyRow label="Efectivo" value={order.cash}/><MoneyRow label="Deuda" value={order.debt}/><MoneyRow label="Ingreso conciliable" value={order.reported_net} emphasis/></dl>
        </section>
        <section aria-label="Tiempos y seguimiento" className="min-w-0 rounded-[18px] border border-neutral-200 bg-white p-4 sm:p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-900"><Clock3 size={17} className="text-neutral-500" aria-hidden="true"/>Tiempos y seguimiento</h3>
          <dl className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[#f7f7f8] p-3 min-[380px]:grid-cols-3">
            <DetailField label="Preparación" value={duration(order.preparation_minutes)}/>
            <DetailField label="Entrega total" value={duration(order.delivery_minutes)}/>
            <DetailField label="Retiro a entrega" value={duration(order.pickup_delivery_minutes)}/>
          </dl>
          {details&&<ol aria-label="Cronología del pedido" className="mt-4 space-y-3 border-l border-neutral-200 pl-4">
            {events.map(([label,key])=><li key={key} className="relative flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs"><span aria-hidden="true" className={`absolute -left-[21px] top-1 size-2.5 rounded-full border-2 border-white ${details[key]?'bg-emerald-500':'bg-neutral-300'}`}/><span className="font-medium text-neutral-700">{label}</span><span className="break-words tabular-nums text-neutral-600">{eventDate(details[key])}</span></li>)}
          </ol>}
        </section>
      </div>

      {(details||order.cancellation_reason)&&<section aria-label="Incidencias" className="border-t border-neutral-200 pt-4">
        <h3 className="text-sm font-semibold text-neutral-900">Incidencias</h3>
        {order.cancellation_reason&&<p className="mt-2 break-words text-sm text-red-700">Motivo de cancelación: {text(order.cancellation_reason)}</p>}
        {details&&<dl className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4"><DetailField label="Cancelado" value={eventDate(details.cancelled_at)}/><DetailField label="Responsable del rechazo" value={text(details.rejection_owner)}/><DetailField label="Reclamo" value={text(details.claim)}/><DetailField label="Motivo de reclamo" value={text(details.claim_reason)}/></dl>}
      </section>}

      <section aria-label="Historial de cambios" className="border-t border-neutral-200 pt-4">
        <Button type="button" variant="secondary" size="sm" disabled={historyLoading} onClick={()=>void history()}><History size={15} aria-hidden="true"/>{historyLoading?'Cargando historial…':'Historial de cambios'}</Button>
        {historyError&&<p role="alert" className="mt-2 text-sm text-red-700">{historyError}</p>}
        {revisions&&<div className="mt-3 space-y-2">{revisions.length?revisions.map(r=><details key={r.id} className="rounded-lg border border-neutral-200 bg-white p-3 text-sm"><summary className="cursor-pointer font-medium">{new Date(r.created_at).toLocaleString('es-AR')}</summary><dl className="mt-2">{Object.entries(r.next_row).filter(([key,value])=>JSON.stringify(r.previous_row[key as keyof typeof r.previous_row])!==JSON.stringify(value)).map(([key,value])=><div key={key} className="break-words border-t border-neutral-100 py-2"><dt className="font-medium">{key}</dt><dd>{JSON.stringify(r.previous_row[key as keyof typeof r.previous_row]??'—')} → {JSON.stringify(value??'—')}</dd></div>)}</dl></details>):<p className="text-sm text-neutral-500">Sin cambios posteriores a la primera importación.</p>}</div>}
      </section>
    </section>
  );
}

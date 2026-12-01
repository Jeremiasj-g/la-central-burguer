'use client';
import { CheckCircle2, WalletCards } from 'lucide-react';
import Skeleton from 'react-loading-skeleton';
import { Button } from '@/shared/components/ui/Button';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import type { DeliverySettlement } from '../types/delivery-management.types';
import { DeliveryEmptyState } from './DeliveryEmptyState';

const action = '!h-9 !rounded-[11px] !px-3 !text-[12px] !font-medium !shadow-none motion-reduce:transition-none';

export function DeliverySettlementList({ items, ready, error, busy, timeZone, onRetry, onCancel, onPay }: {
  items: DeliverySettlement[]; ready: boolean; error: string | null; busy: boolean; timeZone: string;
  onRetry: () => void; onCancel: (id: string) => void; onPay: (id: string) => void;
}) {
  const date = (value: string | number) => new Date(value).toLocaleDateString('es-AR', { timeZone });
  return (
    <section className="min-w-0 rounded-2xl border border-neutral-200/80 bg-white p-4 sm:p-5" aria-busy={!ready && !error}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-4">
        <h2 className="text-[15px] font-semibold text-neutral-900">Historial de liquidaciones</h2>
        {ready && !error ? <span className="text-[12px] tabular-nums text-neutral-500">{items.length} registros</span> : null}
      </header>
      {error ? <div role="alert" className="py-8 text-center text-[12px] text-red-700"><p>{error}</p><Button type="button" size="sm" variant="secondary" className={action + ' mt-3'} onClick={onRetry}>Reintentar</Button></div> : !ready ? (
        <div role="status" aria-label="Cargando liquidaciones" className="divide-y divide-neutral-100">
          {Array.from({ length: 3 }, (_, index) => <div key={index} className="space-y-3 py-5"><Skeleton width="55%" height={17}/><Skeleton width="65%" height={13}/><div className="grid grid-cols-3 gap-3">{Array.from({ length: 3 }, (__, i) => <Skeleton key={i} height={34}/>)}</div><Skeleton width={140} height={20}/></div>)}
        </div>
      ) : items.length ? <div className="divide-y divide-neutral-100">
        {items.map((item) => (
          <article key={item.id} className="space-y-4 py-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0"><h3 className="break-words text-[14px] font-semibold text-neutral-900">{item.driverName}</h3><p className="mt-1 text-[12px] text-neutral-500">{date(item.periodFrom)} — {date(new Date(item.periodTo).getTime() - 1)} · {item.deliveries} entregas</p></div>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${item.status === 'paid' ? 'bg-emerald-50 text-emerald-800' : item.status === 'cancelled' ? 'bg-neutral-100 text-neutral-600' : 'bg-amber-50 text-amber-800'}`}>{item.status === 'paid' ? 'Pagada' : item.status === 'cancelled' ? 'Cancelada' : 'Borrador'}</span>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <div className="min-w-0"><dt className="text-[11px] text-neutral-500">Comisión</dt><dd className="mt-1 break-words text-[15px] font-medium tabular-nums text-neutral-900">{formatCurrency(item.commissionTotal)}</dd></div>
              <div className="min-w-0"><dt className="text-[11px] text-neutral-500">Efectivo cobrado</dt><dd className="mt-1 break-words text-[15px] font-medium tabular-nums text-neutral-900">{formatCurrency(item.cashCollected)}</dd></div>
              <div className="col-span-2 min-w-0 sm:col-span-1"><dt className="text-[11px] text-neutral-500">Saldo neto</dt><dd className={`mt-1 break-words text-[16px] font-semibold tabular-nums ${item.netBalance < 0 ? 'text-red-700' : item.netBalance > 0 ? 'text-emerald-700' : 'text-neutral-900'}`}>{formatCurrency(item.netBalance)}</dd><p className="mt-1 text-[11px] text-neutral-500">{item.netBalance < 0 ? 'A rendir al negocio' : item.netBalance > 0 ? 'A favor del repartidor' : 'Sin saldo'}</p></div>
            </dl>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {item.status === 'draft' ? <><Button type="button" size="sm" variant="secondary" className={action} disabled={busy} onClick={() => onCancel(item.id)}>Cancelar</Button><Button type="button" size="sm" className={action} disabled={busy} onClick={() => onPay(item.id)}><CheckCircle2 size={14}/> Confirmar pago</Button></> : <p className="text-[12px] text-neutral-500">{item.paidAt ? `Cerrada ${formatDateTime(item.paidAt)}` : 'Sin movimiento pendiente'}</p>}
            </div>
          </article>
        ))}
      </div> : <DeliveryEmptyState icon={WalletCards} title="Todavía no hay liquidaciones" description="Generá un borrador para conciliar las entregas de un repartidor."/>}
    </section>
  );
}

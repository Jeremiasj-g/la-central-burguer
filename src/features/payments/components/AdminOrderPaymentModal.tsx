'use client';

import { useEffect, useRef, useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, History, RotateCcw } from 'lucide-react';
import { toast } from 'react-toastify';
import type { Order } from '@/features/pedidos/types/pedido.types';
import { Modal } from '@/shared/components/ui/Modal';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { adminTabClass,adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { Input } from '@/shared/components/ui/Input';
import { Button } from '@/shared/components/ui/Button';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import {
  getAdminOrderPaymentState,
  setAdminOrderPaymentPlan,
  confirmAdminOrderPayment,
  reverseAdminOrderPayment,
  refundAdminOrderPayment,
  type AdminOrderPaymentState,
} from '../services/admin-payments.service';
import { splitPayment } from '../utils/payment.utils';
import type { PaymentMethod } from '../types/payment.types';

const fieldClass = '!h-11 !rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] focus:!bg-white !text-neutral-900 !shadow-none !text-[13px] !font-normal placeholder:!text-neutral-400';

export function AdminOrderPaymentModal({ order, onClose, onSaved }: {
  order: Order;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [data, setData] = useState<AdminOrderPaymentState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [transferInput, setTransferInput] = useState<number|undefined>();
  const [method, setMethod] = useState<PaymentMethod>('transferencia');
  const [amountInput, setAmountInput] = useState<number|undefined>();
  const lock=useRef(false);
  const originalTransfer=useRef<number|undefined>(undefined);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reversalId, setReversalId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseConfirmOpen, setReverseConfirmOpen] = useState(false);
  const [adjustmentKind, setAdjustmentKind] = useState<'reversal' | 'refund'>('reversal');
  const paymentKey = useRef<string | null>(null);
  const reverseKey = useRef<string | null>(null);

  async function load(firstLoad = false) {
    setLoadError(null);
    try {
      const result = await getAdminOrderPaymentState(order.id);
      setData(result);
      if (firstLoad) {
        const proposal = result.plan?.transfer ??
          (result.preference === 'transferencia' ? result.total : 0);
        setTransferInput(proposal);originalTransfer.current=proposal;
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'No se pudieron consultar los cobros.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(true);
    // Order is fixed for the lifetime of the modal (keyed by id).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id]);

  const transfer=transferInput??null;
  const split = data && transfer !== null
    ? (() => { try { return splitPayment(data.total, transfer); } catch { return null; } })()
    : null;
  const plannedTransfer = data?.plan?.transfer ?? 0;
  const plannedCash = data?.plan?.cash ?? 0;
  const planChanged = Boolean(split && data?.plan &&
    (split.transfer !== plannedTransfer || split.cash !== plannedCash));
  const isCanceled = data?.status === 'cancelado';
  const canSavePlan = Boolean(split && !busy && !loading && !loadError && !isCanceled
    && (!data?.plan || planChanged));
  const paidTransfer = data?.summary.transfer ?? 0;
  const paidCash = data?.summary.cash ?? 0;
  const remainingTransfer = Math.max(0, plannedTransfer - paidTransfer);
  const remainingCash = Math.max(0, plannedCash - paidCash);
  const amount=amountInput??null;
  const methodRemaining = method === 'transferencia' ? remainingTransfer : remainingCash;
  const deliveryCashBlocked = method === 'efectivo' && data?.deliveryMethod === 'delivery';
  const canConfirm = Boolean(data?.plan && !planChanged && !busy && !loading && !loadError && !isCanceled
    && amount !== null && amount > 0 && amount <= methodRemaining && !deliveryCashBlocked);
  const selectedReversal = data?.movements.find(m => m.id === reversalId);
  const isReversed = (id: string) => Boolean(data?.movements.some(m => m.relatedMovementId === id));
  const canReverse = Boolean(selectedReversal?.kind === 'payment'
    && (adjustmentKind === 'refund'
      ? ['admin','counter'].includes(selectedReversal.source)
      : selectedReversal.source === 'admin')
    && !isReversed(selectedReversal.id) && reverseReason.trim().length >= 8 && !busy);

  const requestNavigation=useAdminUnsavedChanges(busy||(!loading&&(transferInput!==originalTransfer.current||amountInput!==undefined||reverseReason.trim()!=='')));
  function close(){if(!lock.current&&!confirmOpen&&!reverseConfirmOpen)requestNavigation(onClose);}
  async function savePlan() {
    if (!split || !data || !canSavePlan||lock.current) return;
    lock.current=true;setBusy(true);
    try {
      await setAdminOrderPaymentPlan(order.id, split.transfer, split.cash);
      originalTransfer.current=split.transfer;
      setTransferInput(split.transfer);
      await load();
      setAmountInput(undefined);
      paymentKey.current = null;
      toast.success('Distribución de cobro guardada.');
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar la distribución.');
    } finally {lock.current=false;setBusy(false); }
  }

  async function confirmPayment() {
    if (!canConfirm || amount === null||lock.current) return;
    lock.current=true;setBusy(true);
    try {
      paymentKey.current ??= crypto.randomUUID();
      await confirmAdminOrderPayment(order.id, method, amount, paymentKey.current);
      paymentKey.current = null;
      setConfirmOpen(false);
      setAmountInput(undefined);
      await load();
      onSaved();
      toast.success('Cobro confirmado y registrado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo confirmar el cobro.');
    } finally {lock.current=false;setBusy(false); }
  }

  async function reversePayment() {
    if (!selectedReversal || !canReverse||lock.current) return;
    lock.current=true;setBusy(true);
    try {
      reverseKey.current ??= crypto.randomUUID();
      if (adjustmentKind === 'refund') {
        await refundAdminOrderPayment(selectedReversal.id, reverseReason, reverseKey.current);
      } else {
        await reverseAdminOrderPayment(selectedReversal.id, reverseReason, reverseKey.current);
      }
      reverseKey.current = null;
      setReverseConfirmOpen(false);
      setReversalId(null);
      setReverseReason('');
      await load();
      onSaved();
      toast.success(adjustmentKind === 'refund' ? 'Reintegro registrado con su motivo.' : 'Corrección registrada con su motivo.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo corregir el cobro.');
    } finally {lock.current=false;setBusy(false); }
  }

  const summary = data?.summary;
  const statusLabel = summary?.status === 'cobrado' ? 'Cobrado'
    : summary?.status === 'parcial' ? 'Cobrado parcialmente'
    : summary?.status === 'excedente' ? 'Requiere revisión' : 'Sin cobrar';

  return (
    <>
      <Modal open onClose={close} focusScrollMode="text-entry"
        title={`Cobro · ${order.orderCode}`} size="xl" theme="light"
        panelClassName="!max-w-[1080px] !rounded-[20px] !shadow-[0_8px_24px_rgba(17,16,15,.12)]"
        bodyClassName="sm:!px-6 [scrollbar-gutter:stable] [overflow-anchor:none]"
        footerClassName="border-t border-neutral-100 bg-white px-4 py-3 sm:px-6"
        footer={<Button type="button" variant="secondary" onClick={close} disabled={busy}
          className="!h-10 !rounded-[11px] !text-[12px]">Cerrar</Button>}>
        {loading ? (
          <div role="status" aria-label="Consultando cobros" className="grid gap-5 animate-pulse motion-reduce:animate-none lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-6">
            <div className="space-y-3 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-neutral-100 lg:pl-6">
              <div className="flex items-center justify-between gap-3"><div className="h-11 w-2/5 rounded-lg bg-neutral-100"/><div className="h-6 w-24 rounded-full bg-neutral-100"/></div>
              <div className="grid grid-cols-2 gap-3 border-y border-neutral-100 py-3">{[0,1].map(i=><div key={i} className="space-y-2"><div className="h-3 w-24 max-w-full rounded bg-neutral-100"/><div className="h-6 w-28 max-w-full rounded bg-neutral-100"/></div>)}</div>
            </div>
            <div className="space-y-4 lg:col-start-1 lg:row-start-1 lg:row-span-2">
              {[0,1].map(i=><div key={i} className="space-y-3 border-b border-neutral-100 pb-4"><div className="h-4 w-2/5 rounded bg-neutral-100"/><div className="h-3 w-full rounded bg-neutral-100"/><div className="h-10 rounded-[11px] bg-neutral-100"/><div className="h-10 rounded-[11px] bg-neutral-100"/><div className="ml-auto h-10 w-44 max-w-full rounded-[11px] bg-neutral-100"/></div>)}
            </div>
            <div className="space-y-3 lg:col-start-2 lg:row-start-2 lg:border-l lg:border-neutral-100 lg:pl-6"><div className="h-4 w-2/5 rounded bg-neutral-100"/>{[0,1,2].map(i=><div key={i} className="flex h-14 items-center justify-between gap-4 border-b border-neutral-100"><div className="w-3/5 space-y-2"><div className="h-3 w-full rounded bg-neutral-100"/><div className="h-3 w-2/3 rounded bg-neutral-100"/></div><div className="h-4 w-20 rounded bg-neutral-100"/></div>)}</div>
          </div>
        ) : loadError || !data ? (
          <div role="alert" className="space-y-3 py-3 text-[12px] text-red-600">
            <p>{loadError ?? 'No hay datos del pedido.'}</p>
            <Button variant="secondary" onClick={() => { setLoading(true); void load(true); }}>Reintentar</Button>
          </div>
        ) : (
          <div className="grid min-w-0 items-start gap-y-5 text-[13px] text-neutral-700 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-6">
            <section aria-label="Resumen del cobro" className="min-w-0 space-y-3 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-neutral-100 lg:pl-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] text-neutral-500">Total del pedido</p>
                <p className="mt-1 break-words text-[28px] font-semibold tabular-nums leading-none tracking-[-.045em] text-neutral-950">
                  {formatCurrency(data.total)}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${summary?.status === 'cobrado'
                ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{statusLabel}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 border-y border-neutral-100 py-3">
              <div>
                <p className="text-[11px] text-neutral-500">Recibido</p>
                <p className="mt-1 text-[17px] font-semibold tabular-nums">{formatCurrency(summary?.received ?? 0)}</p>
              </div>
              <div>
                <p className="text-[11px] text-neutral-500">Pendiente del cliente</p>
                <p className="mt-1 text-[17px] font-semibold tabular-nums">{formatCurrency(summary?.pending ?? 0)}</p>
              </div>
            </div>

            {data.legacy && !data.plan && data.movements.length === 0 ? (
              <p className="text-[11px] leading-5 text-amber-800">
                Pedido anterior al nuevo registro de cobros. Su medio de pago declarado
                no demuestra que el dinero haya sido recibido.
              </p>
            ) : null}
            {summary && summary.overpaid > 0 ? (
              <p role="alert" className="text-[11px] text-red-600">
                Hay {formatCurrency(summary.overpaid)} cobrados de más. Requiere un ajuste autorizado.
              </p>
            ) : null}

            </section>
            <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1 lg:row-span-2">
            <section aria-label="Distribución prevista del cobro" className="min-w-0 space-y-3">
              <h3 className="text-[14px] font-semibold text-neutral-900">Distribución del pago</h3>
              <p className="text-[11px] leading-5 text-neutral-500">
                Indicá cuánto se pagará por transferencia. El efectivo se calcula solo.
                Esto no confirma dinero recibido.
              </p>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2 sm:items-end">
              <div className="min-w-0 space-y-1.5">
              <label htmlFor="payment-transfer-plan" className="block text-[12px] font-medium text-neutral-700">
                Transferencia prevista
              </label>
              <NumericInput id="payment-transfer-plan" kind="money" liveMoneyFormat zeroAsEmpty={false} min={0} max={data.total} value={transferInput} onValueChange={setTransferInput} disabled={busy||isCanceled} placeholder="Ej.: $5.000,00" className={fieldClass}/>
              </div>
              <div className="min-w-0 space-y-1.5">
                <p className="text-[12px] font-medium text-neutral-700">Efectivo previsto</p>
                <p className="flex min-h-11 items-center break-all border-b border-neutral-200 px-1 text-[15px] font-semibold tabular-nums text-neutral-900">{split ? formatCurrency(split.cash) : '—'}</p>
              </div>
              </div>
              <div className="min-h-4 text-[11px] leading-4"><p role="status" className={"text-red-600 transition-opacity duration-200 motion-reduce:transition-none "+(!split?"opacity-100":"opacity-0")} aria-hidden={!!split}>Ingresá un importe válido entre $0 y el total.</p></div>
              <div className="flex justify-end"><Button type="button" onClick={() => void savePlan()} disabled={!canSavePlan}
                className="!h-10 !w-full !rounded-[11px] !text-[12px] !font-medium !shadow-none sm:!w-auto">
                Guardar distribución
              </Button></div>
            </section>

            <section aria-label="Confirmar dinero recibido" className="min-w-0 space-y-3 border-t border-neutral-100 pt-5">
              <h3 className="text-[14px] font-semibold text-neutral-900">Confirmar cobro recibido</h3>
              <p className="text-[11px] leading-5 text-neutral-500">
                Confirmá una transferencia solo después de verla acreditada.
                El efectivo se confirma al recibirlo.
              </p>
              <div role="group" aria-label="Medio de cobro" className={adminTabListClass}>
                {(['transferencia','efectivo'] as const).map(value => (
                  <button key={value} type="button" disabled={busy}
                    aria-pressed={method === value}
                    onClick={() => {
                      setMethod(value);
                      setAmountInput(undefined);
                      paymentKey.current = null;
                    }}
                    className={adminTabClass(method===value)+' flex flex-1 items-center justify-center gap-1.5'}>
                    {value === 'transferencia' ? <CreditCard size={15} /> : <Banknote size={15} />}
                    {value === 'transferencia' ? 'Transferencia' : 'Efectivo'}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-neutral-500">
                Disponible para confirmar: <strong className="text-neutral-800">{formatCurrency(methodRemaining)}</strong>
              </p>
              <div className="grid min-h-10 content-start text-[11px] leading-5" aria-live="polite">
              {deliveryCashBlocked ? (
                <p className="text-[11px] leading-5 text-amber-800">
                  El efectivo de delivery lo confirmará el repartidor cuando entregue el pedido.
                </p>
              ) : null}
              {planChanged ? (
                <p className="text-[11px] text-amber-800">Guardá primero la nueva distribución.</p>
              ) : null}
              </div>
              <label htmlFor="payment-amount" className="block text-[12px] font-medium text-neutral-700">
                Importe recibido
              </label>
              <NumericInput id="payment-amount" kind="money" liveMoneyFormat min={0.01} max={methodRemaining} value={amountInput} onValueChange={value=>{
                  setAmountInput(value);
                  paymentKey.current = null;
                }}
                disabled={busy || isCanceled || !data.plan || deliveryCashBlocked}
                placeholder="Ej.: $5.000,00" className={fieldClass} />
              <div className="flex justify-end"><Button type="button" disabled={!canConfirm} onClick={() => setConfirmOpen(true)}
                className="!h-10 !w-full !rounded-[11px] !text-[12px] !font-medium !shadow-none sm:!w-auto">
                <CheckCircle2 size={16} /> Confirmar {method === 'transferencia' ? 'transferencia' : 'efectivo'}
              </Button></div>
            </section>

            </div>
            <section aria-label="Historial de movimientos" className="min-w-0 space-y-3 border-t border-neutral-100 pt-4 lg:col-start-2 lg:row-start-2 lg:h-full lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold text-neutral-900">
                <History size={16} /> Movimientos registrados
              </h3>
              {data.movements.length === 0 ? (
                <div className="flex min-h-[160px] items-center justify-center border-y border-neutral-100 px-4 py-5 text-center"><p className="max-w-[220px] text-xs leading-5 text-neutral-500">Todavía no hay cobros confirmados en este registro.</p></div>
              ) : (
                <div className="custom-scrollbar min-h-[160px] max-h-[240px] divide-y divide-neutral-100 overflow-y-auto border-y border-neutral-100 pr-1 [scrollbar-gutter:stable] [overflow-anchor:none]">
                  {data.movements.map(movement => (
                    <div key={movement.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-neutral-800">
                          {movement.kind === 'payment' ? 'Cobro' : movement.kind === 'refund' ? 'Reintegro' : 'Corrección'}
                          {' · '}{movement.method === 'efectivo' ? 'Efectivo' : 'Transferencia'}
                        </p>
                        <p className="mt-0.5 text-[10px] text-neutral-500">{formatDateTime(movement.confirmedAt)}</p>
                        {movement.reason ? <p className="mt-1 text-[10px] text-neutral-500">{movement.reason}</p> : null}
                        {movement.kind === 'payment' && ['admin','counter'].includes(movement.source) && !isReversed(movement.id) && !isCanceled ? (
                          <button type="button" disabled={busy} onClick={() => {
                            setReversalId(movement.id);
                            setAdjustmentKind(movement.source === 'counter' ? 'refund' : 'reversal');
                            setReverseReason('');
                            reverseKey.current = null;
                          }} className="mt-1 inline-flex min-h-8 items-center gap-1 text-[11px] text-red-600 transition-colors duration-200 motion-reduce:transition-none hover:underline focus-visible:outline-central-orange disabled:opacity-40">
                            <RotateCcw size={12}/> {movement.source === 'counter' ? 'Registrar reintegro' : 'Corregir o reintegrar'}
                          </button>
                        ) : null}
                      </div>
                      <strong className="shrink-0 text-[12px] tabular-nums">
                        {movement.kind === 'payment' ? '+' : '−'}{formatCurrency(movement.amount)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
              {selectedReversal && !isReversed(selectedReversal.id) ? (
                <div className="space-y-2 border-t border-neutral-100 pt-3">
                  <p className="text-[12px] font-medium text-neutral-700">
                    {adjustmentKind === 'refund' ? 'Reintegrar' : 'Corregir'} {formatCurrency(selectedReversal.amount)} de {selectedReversal.method}
                  </p>
                  {selectedReversal.source === 'admin' ? (
                    <div role="group" aria-label="Tipo de ajuste" className={adminTabListClass}>
                      <button type="button" disabled={busy} aria-pressed={adjustmentKind==='reversal'} className={adminTabClass(adjustmentKind==='reversal')+' flex-1 !px-2 !text-[11px]'} onClick={() => { setAdjustmentKind('reversal'); reverseKey.current = null; }}>Error de registro</button>
                      <button type="button" disabled={busy} aria-pressed={adjustmentKind==='refund'} className={adminTabClass(adjustmentKind==='refund')+' flex-1 !px-2 !text-[11px]'} onClick={() => { setAdjustmentKind('refund'); reverseKey.current = null; }}>Dinero devuelto</button>
                    </div>
                  ) : null}
                  {adjustmentKind === 'refund' ? (
                    <p className="text-[11px] text-amber-800">Registrá este reintegro únicamente después de devolver la totalidad del importe al cliente.</p>
                  ) : null}
                  <label htmlFor="payment-reversal-reason" className="text-[11px] text-neutral-600">
                    Motivo de corrección
                  </label>
                  <Input id="payment-reversal-reason" value={reverseReason} maxLength={400}
                    onChange={event => { setReverseReason(event.target.value); reverseKey.current = null; }}
                    placeholder="Ej.: se registró como transferencia por error"
                    className={fieldClass} disabled={busy} />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={() => setReversalId(null)}
                      disabled={busy} className="!rounded-[10px] !text-[11px]">Cancelar</Button>
                    <Button type="button" variant="danger" size="sm" disabled={!canReverse}
                      onClick={() => setReverseConfirmOpen(true)} className="!rounded-[10px] !text-[11px]">
                      {adjustmentKind === 'refund' ? 'Registrar reintegro' : 'Confirmar corrección'}
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={confirmOpen} theme="light" title="Confirmar dinero recibido"
        description={`¿Verificaste que recibiste ${formatCurrency(amount ?? 0)} por ${method}? Este movimiento quedará registrado.`}
        confirmLabel="Sí, registrar cobro" isLoading={busy}
        onCancel={() => { if (!busy) setConfirmOpen(false); }}
        onConfirm={() => void confirmPayment()} />
      <ConfirmDialog open={reverseConfirmOpen} theme="light" title={adjustmentKind === 'refund' ? 'Registrar dinero reintegrado' : 'Revertir cobro'}
        tone="danger"
        description={adjustmentKind === 'refund' ? `¿Confirmás que ya devolviste ${formatCurrency(selectedReversal?.amount ?? 0)} al cliente por ${selectedReversal?.method}? Quedará registrado en el historial.` : `Se registrará la reversión de ${formatCurrency(selectedReversal?.amount ?? 0)}. El movimiento original permanecerá en el historial.`}
        confirmLabel="Sí, corregir" isLoading={busy}
        onCancel={() => { if (!busy) setReverseConfirmOpen(false); }}
        onConfirm={() => void reversePayment()} />
    </>
  );
}

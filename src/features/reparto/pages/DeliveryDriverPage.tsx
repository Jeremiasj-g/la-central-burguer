'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Banknote,
  Bike,
  Check,
  CheckCircle2,
  ChevronRight,
  LogOut,
  ReceiptText,
  RefreshCw,
  Route,
  ShieldCheck,
  WalletCards,
  XCircle,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { AnimatedFormattedValue } from '@/shared/components/ui/AnimatedValue';
import { DeliveryPwaControls } from '../components/DeliveryPwaControls';
import { AssignmentCard, SummaryCard } from '../components/DeliveryDriverCards';
import { DeliveryDriverDetailModal } from '../components/DeliveryDriverDetailModal';
import { DeliveryDriverSkeleton } from '../components/DeliveryDriverSkeleton';
import { NEXT_STATUS, STATUS_LABELS } from '../utils/delivery-driver-presentation';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { Modal } from '@/shared/components/ui/Modal';
import { ROUTES } from '@/shared/constants/routes';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import {
  advanceDeliveryAssignment,
  getDeliveryDriverDashboard,
  getDeliveryDriverDeliveryDetail,
  isDeliveryDriverLoggedIn,
  logoutDeliveryDriver,
  rejectDeliveryAssignment,
  showLocalDeliveryAssignmentNotification,
  subscribeToDriverDeliveries,
} from '../services/delivery-driver.service';
import type {
  DeliveryDriverAssignment,
  DeliveryDriverDashboard,
  DeliveryDriverDeliveryDetail,
} from '../types/delivery-management.types';

const IOS_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", Inter, system-ui, sans-serif';

const REJECTION_REASONS = [
  'Demora en la entrega',
  'Cliente cambió de opinión',
  'Cliente no quiso recibir el pedido',
  'Inconveniente con el pedido',
  'Otro motivo',
] as const;

export function DeliveryDriverPage() {
  const router = useRouter();
  const [data, setData] = useState<DeliveryDriverDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelivery, setConfirmDelivery] = useState<DeliveryDriverAssignment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const detailRequest = useRef(0);
  const mutationInFlight = useRef(false);
  const [rejectingItem, setRejectingItem] = useState<DeliveryDriverAssignment | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>(REJECTION_REASONS[0]);
  const [rejectionDetail, setRejectionDetail] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deliveryDetail, setDeliveryDetail] = useState<DeliveryDriverDeliveryDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const knownAssignmentIds = useRef<Set<string>>(new Set());
  const assignmentsInitialized = useRef(false);
  const quietSyncInFlight = useRef(false);

  const load = useCallback(async (
    background = false,
    detectNewAssignments = false,
    quiet = false,
  ) => {
    if (quiet && quietSyncInFlight.current) return;
    if (quiet) quietSyncInFlight.current = true;

    if (background && !quiet) setRefreshing(true);
    if (!background) setLoading(true);

    try {
      const next = await getDeliveryDriverDashboard();
      const nextIds = new Set(next.activeAssignments.map((item) => item.id));
      const newAssignments = assignmentsInitialized.current
        ? next.activeAssignments.filter((item) => !knownAssignmentIds.current.has(item.id))
        : [];

      if (detectNewAssignments && newAssignments.length > 0) {
        toast.success(`Nuevo pedido asignado: ${newAssignments[0].orderCode}`);

        void Promise.allSettled(
          newAssignments.map((item) =>
            showLocalDeliveryAssignmentNotification({
              assignmentId: item.id,
              orderCode: item.orderCode,
              customerName: item.customerName,
            }),
          ),
        );
      }

      knownAssignmentIds.current = nextIds;
      assignmentsInitialized.current = true;
      setData(next);
      setLoadError(null);
    } catch (error) {
      if (!quiet) {
        const message = error instanceof Error ? error.message : 'No se pudo cargar el panel.';
        setLoadError(message);
        toast.error(message);
      }
    } finally {
      if (quiet) quietSyncInFlight.current = false;
      setLoading(false);
      if (!quiet) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let unsubscribe = () => undefined;
    let connected = false;
    let lastSync = Date.now();

    const scheduleRealtimeRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        lastSync = Date.now();
        void load(true, true, true);
      }, 180);
    };

    const syncOnResume = () => {
      if (document.visibilityState === 'visible') {
        void load(true, true, true);
      }
    };

    const syncFromServiceWorker = (event: MessageEvent) => {
      if (event.data?.type === 'DELIVERY_PUSH_RECEIVED') {
        void load(true, true, true);
      }
    };

    async function initialize() {
      try {
        const logged = await isDeliveryDriverLoggedIn();
        if (!active) return;
        if (!logged) {
          router.replace(ROUTES.deliveryLogin);
          return;
        }

        await load();
        if (!active) return;

        unsubscribe = subscribeToDriverDeliveries(scheduleRealtimeRefresh, (ready) => {
          connected = ready;
          if (active) setRealtimeConnected(ready);
          if (ready) scheduleRealtimeRefresh();
        });

        // Realtime is the primary signal. A slower watchdog also covers tables
        // not published to Realtime and changes missed during reconnect.
        pollTimer = setInterval(() => {
          const interval = connected ? 60_000 : 5_000;
          if (document.visibilityState === 'visible' && Date.now() - lastSync >= interval) {
            lastSync = Date.now();
            void load(true, true, true);
          }
        }, 5000);

        window.addEventListener('focus', syncOnResume);
        document.addEventListener('visibilitychange', syncOnResume);
        navigator.serviceWorker?.addEventListener('message', syncFromServiceWorker);
      } catch {
        if (active) router.replace(ROUTES.deliveryLogin);
      }
    }

    void initialize();

    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      if (pollTimer) clearInterval(pollTimer);
      window.removeEventListener('focus', syncOnResume);
      document.removeEventListener('visibilitychange', syncOnResume);
      navigator.serviceWorker?.removeEventListener('message', syncFromServiceWorker);
      unsubscribe();
    };
  }, [load, router]);

  async function handleAdvance(item: DeliveryDriverAssignment, confirmed = false) {
    if (mutationInFlight.current) return;
    const current = data?.activeAssignments.find((assignment) => assignment.id === item.id);
    if (!current || current.status !== item.status) {
      setConfirmDelivery(null);
      toast.warning('El estado del pedido cambió. Actualizá el panel.');
      return;
    }
    const transition = NEXT_STATUS[current.status];
    if (!transition) return;
    if (transition.next === 'delivered' && !confirmed) {
      setConfirmDelivery(current);
      return;
    }
    if (confirmed && current.cashToCollect !== item.cashToCollect) {
      setConfirmDelivery(current);
      toast.info('El importe cambió. Revisá el cobro antes de confirmar.');
      return;
    }
    mutationInFlight.current = true;
    setBusyId(item.id);
    try {
      await advanceDeliveryAssignment(item.id, transition.next);
      setConfirmDelivery(null);
      toast.success(transition.next === 'delivered' ? 'Entrega confirmada.' : `Pedido actualizado: ${STATUS_LABELS[transition.next]}.`);
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo actualizar la entrega.');
    } finally {
      mutationInFlight.current = false;
      setBusyId(null);
    }
  }

  async function handleReject() {
    if (!rejectingItem || mutationInFlight.current) return;
    const detail = rejectionDetail.trim();
    if (rejectionReason === 'Otro motivo' && !detail) {
      toast.info('Contanos brevemente el motivo del rechazo.');
      return;
    }

    const reason = detail && rejectionReason !== 'Otro motivo'
      ? `${rejectionReason}: ${detail}`
      : detail || rejectionReason;

    mutationInFlight.current = true;
    setBusyId(rejectingItem.id);
    try {
      await rejectDeliveryAssignment(rejectingItem.id, reason);
      toast.success('Pedido registrado como rechazado por el cliente.');
      setRejectingItem(null);
      setRejectionReason(REJECTION_REASONS[0]);
      setRejectionDetail('');
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo registrar el rechazo.');
    } finally {
      mutationInFlight.current = false;
      setBusyId(null);
    }
  }

  async function openDeliveryDetail(assignmentId: string) {
    const request = ++detailRequest.current;
    setDetailId(assignmentId);
    setDeliveryDetail(null);
    setDetailLoading(true);
    try {
      const result = await getDeliveryDriverDeliveryDetail(assignmentId);
      if (request === detailRequest.current) setDeliveryDetail(result);
    } catch (error) {
      if (request === detailRequest.current) {
        toast.error(error instanceof Error ? error.message : 'No se pudo cargar el detalle de la entrega.');
        setDetailId(null);
      }
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  }

  async function logout() {
    await logoutDeliveryDriver();
    router.replace(ROUTES.deliveryLogin);
  }

  const recent = useMemo(() => data?.recentDeliveries ?? [], [data]);

  if (!data && loadError && !loading) {
    return <main className="grid min-h-screen place-items-center bg-[#F2F2F7] p-5" style={{ fontFamily: IOS_FONT }}><div role="alert" className="text-center"><p className="font-medium text-neutral-900">No se pudo cargar el panel.</p><p className="mt-2 text-sm text-neutral-600">{loadError}</p><button type="button" onClick={() => void load()} className="mt-4 rounded-xl bg-central-orange px-4 py-2.5 text-sm font-medium text-white">Reintentar</button></div></main>;
  }
  if (loading || !data) return <DeliveryDriverSkeleton />;

  return (
    <main className="min-h-screen bg-[#F2F2F7] pb-20 text-[#1C1C1E]" style={{ fontFamily: IOS_FONT }}>
      <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-[#F2F2F7]/88 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-white text-[#FF9500] shadow-sm"><Bike size={18} /></span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${realtimeConnected ? 'bg-[#34C759]' : 'bg-[#FF9500]'}`} /><p className="text-[10px] font-medium text-[#8E8E93]">{realtimeConnected ? 'Actualización en vivo' : 'Sincronización periódica'}</p></div>
              <p className="mt-0.5 truncate text-[16px] font-semibold tracking-[-0.015em]">{data.driver.fullName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => void load(true)} className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white text-[#636366] shadow-sm transition active:scale-95" aria-label="Actualizar">
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button onClick={() => void logout()} className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white text-[#636366] shadow-sm transition active:scale-95" aria-label="Cerrar sesión">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <section className="mb-5">
          <p className="text-[13px] text-[#8E8E93]">Resumen</p>
          <h1 className="mt-0.5 text-[28px] font-semibold tracking-[-0.045em] text-[#1C1C1E]">Tus entregas</h1>
          <p className="mt-1 max-w-xl text-[14px] leading-5 text-[#8E8E93]">Los pedidos asignados aparecen automáticamente y cambian de estado en tiempo real.</p>
        </section>

        <DeliveryPwaControls />

        <section className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 sm:gap-3">
          <SummaryCard icon={Route} label="Activos" value={String(data.summary.activeAssignments)} helper="Pedidos en curso" />
          <SummaryCard label="Hoy" value={formatCurrency(data.summary.todayCommission)} helper="Comisión ganada" />
          <SummaryCard icon={WalletCards} label="Este mes" value={formatCurrency(data.summary.monthCommission)} helper="Comisión acumulada" />
          <SummaryCard icon={Banknote} label="Efectivo" value={formatCurrency(data.summary.cashPending)} helper="Pendiente de rendir" />
        </section>

        <section className="mt-8">
          <div className="mb-3 flex items-end justify-between gap-3 px-1">
            <div><p className="text-[13px] text-[#8E8E93]">Operación</p><h2 className="mt-0.5 text-[21px] font-semibold tracking-[-0.025em]">En curso</h2></div>
            <span className="rounded-full bg-white px-3 py-1 text-[12px] font-medium text-[#636366] shadow-sm"><AnimatedFormattedValue value={String(data.activeAssignments.length)} /></span>
          </div>

          <div className="space-y-4">
            {data.activeAssignments.map((item) => (
              <AssignmentCard key={item.id} item={item} busy={Boolean(busyId)} onAdvance={(assignment) => void handleAdvance(assignment)} onReject={setRejectingItem} />
            ))}

            {data.activeAssignments.length === 0 ? (
              <div className="rounded-[26px] bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#EAF8EE] text-[#34C759]"><CheckCircle2 size={21} /></span>
                <p className="mt-4 text-[17px] font-semibold tracking-[-0.015em]">Todo al día</p>
                <p className="mx-auto mt-1 max-w-xs text-[13px] leading-5 text-[#8E8E93]">No tenés entregas pendientes. El próximo pedido aparecerá acá apenas te lo asignen.</p>
              </div>
            ) : null}
          </div>
        </section>

        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          <section className="overflow-hidden rounded-[26px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025),0_12px_34px_rgba(0,0,0,0.025)]">
            <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
              <div><p className="text-[12px] text-[#8E8E93]">Historial</p><h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.02em]">Pedidos entregados</h2></div>
              <ReceiptText size={18} className="text-[#AEAEB2]" />
            </div>
            <div className="border-t border-[#E5E5EA]">
              {recent.map((item) => (
                <button key={item.id} type="button" onClick={() => void openDeliveryDetail(item.id)} className="flex w-full cursor-pointer items-center gap-3 border-b border-[#E5E5EA] px-5 py-3.5 text-left transition last:border-b-0 active:bg-[#F2F2F7]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#EAF8EE] text-[#34C759]"><Check size={15} /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium text-[#1C1C1E]">{item.orderCode} · {item.customerName}</span><span className="mt-0.5 block text-[11px] text-[#8E8E93]">{formatDateTime(item.deliveredAt)}</span></span>
                  <span className="text-right"><span className="block text-[13px] font-semibold text-[#34C759]">+{formatCurrency(item.commissionAmount)}</span><span className="mt-0.5 block text-[10px] text-[#AEAEB2]">Ver detalle</span></span>
                  <ChevronRight size={15} className="shrink-0 text-[#C7C7CC]" />
                </button>
              ))}
              {recent.length === 0 ? <p className="px-5 py-9 text-center text-[13px] text-[#8E8E93]">Todavía no hay entregas finalizadas.</p> : null}
            </div>
          </section>

          <section className="overflow-hidden rounded-[26px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025),0_12px_34px_rgba(0,0,0,0.025)]">
            <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
              <div><p className="text-[12px] text-[#8E8E93]">Liquidaciones</p><h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.02em]">Estado de pagos</h2></div>
              <ShieldCheck size={18} className="text-[#AEAEB2]" />
            </div>
            <div className="border-t border-[#E5E5EA]">
              {data.settlements.slice(0, 6).map((item) => (
                <div key={item.id} className="border-b border-[#E5E5EA] px-5 py-3.5 last:border-b-0">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-[14px] font-medium">{item.deliveries} entregas</p><p className="mt-0.5 text-[11px] text-[#8E8E93]">{new Date(item.periodFrom).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })} — {new Date(new Date(item.periodTo).getTime() - 1).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}</p></div>
                    <span className="rounded-full px-2.5 py-1 text-[10px] font-medium" style={{ color: item.status === 'paid' ? '#248A3D' : item.status === 'cancelled' ? '#D70015' : '#9A6700', backgroundColor: item.status === 'paid' ? '#EAF8EE' : item.status === 'cancelled' ? '#FFF0EF' : '#FFF7E8' }}>{item.status === 'paid' ? 'Pagada' : item.status === 'cancelled' ? 'Cancelada' : 'Pendiente'}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[12px]"><span className="text-[#8E8E93]">Comisión</span><span className="font-medium">{formatCurrency(item.commissionTotal)}</span></div>
                </div>
              ))}
              {data.settlements.length === 0 ? <p className="px-5 py-9 text-center text-[13px] text-[#8E8E93]">No hay liquidaciones generadas.</p> : null}
            </div>
          </section>
        </div>
      </div>

      <Modal open={Boolean(rejectingItem)} onClose={() => { if (mutationInFlight.current) return; setRejectingItem(null); setRejectionReason(REJECTION_REASONS[0]); setRejectionDetail(''); }} title="Cliente rechazó el pedido" theme="light" size="md" panelClassName="!bg-[#F2F2F7] !rounded-[24px]">
        <div className="space-y-4">
          <div className="rounded-[20px] bg-[#FFF0EF] p-4 text-[12px] leading-5 text-[#D70015]">El pedido se cancelará y esta entrega no generará comisión. El motivo quedará guardado en el historial.</div>
          <div className="overflow-hidden rounded-[22px] bg-white">
            {REJECTION_REASONS.map((reason) => (
              <label key={reason} className="flex cursor-pointer items-center justify-between gap-3 border-b border-[#E5E5EA] px-4 py-3.5 last:border-b-0">
                <span className="text-[14px] text-[#1C1C1E]">{reason}</span>
                <input type="radio" name="rejection-reason" checked={rejectionReason === reason} onChange={() => setRejectionReason(reason)} className="h-4 w-4 accent-central-orange focus-visible:outline-2 focus-visible:outline-central-orange" />
              </label>
            ))}
          </div>
          <label className="block rounded-[22px] bg-white p-4">
            <span className="mb-2 block text-[11px] text-[#8E8E93]">Detalle opcional</span>
            <textarea value={rejectionDetail} onChange={(event) => setRejectionDetail(event.target.value)} rows={3} maxLength={240} placeholder={rejectionReason === 'Otro motivo' ? 'Contanos qué ocurrió…' : 'Podés agregar un detalle…'} className="w-full resize-none rounded-md bg-transparent text-[14px] leading-5 text-[#1C1C1E] placeholder:text-[#8E8E93] focus-visible:outline-2 focus-visible:outline-central-orange" />
          </label>
          <button type="button" onClick={() => void handleReject()} disabled={!rejectingItem || busyId === rejectingItem.id} className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[15px] bg-[#FF3B30] text-[15px] font-semibold text-white transition active:scale-[0.985] disabled:opacity-50"><XCircle size={16} /> Confirmar rechazo</button>
        </div>
      </Modal>

      <DeliveryDriverDetailModal detail={deliveryDetail} loading={detailLoading} open={Boolean(detailId)} onClose={() => { detailRequest.current += 1; setDetailId(null); setDeliveryDetail(null); }} />
      <ConfirmDialog open={Boolean(confirmDelivery)} title="Confirmar entrega" theme="light" confirmLabel="Confirmar entrega"
        description={confirmDelivery ? confirmDelivery.cashToCollect > 0
          ? `¿Confirmás que entregaste ${confirmDelivery.orderCode} y recibiste ${formatCurrency(confirmDelivery.cashToCollect)} en efectivo? Este importe quedará registrado para tu rendición.`
          : `¿Confirmás que entregaste el pedido ${confirmDelivery.orderCode}? No tenés efectivo para cobrar.` : ''}
        isLoading={Boolean(busyId)} onCancel={() => { if (!mutationInFlight.current) setConfirmDelivery(null); }}
        onConfirm={() => { if (confirmDelivery) return handleAdvance(confirmDelivery, true); }} />
    </main>
  );
}

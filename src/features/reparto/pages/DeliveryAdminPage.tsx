'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CircleHelp,
  ExternalLink,
  History,
  PackageCheck,
  Package,
  Route,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  UserPlus,
  Users,
  WalletCards,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useBusinessConfig } from '@/features/configuracion/hooks/useBusinessConfig';
import { Button } from '@/shared/components/ui/Button';
import { adminTabListClass, adminTabClass } from '@/shared/components/ui/admin-tab.styles';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { DatePickerField } from '@/shared/components/ui/DatePickerField';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchableSelect } from '@/shared/components/ui/SearchableSelect';
import { Select } from '@/shared/components/ui/Select';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import { DeliveryAdminSkeleton } from '../components/DeliveryAdminSkeleton';
import { DeliveryMetricCard } from '../components/DeliveryMetricCard';
import { DeliveryEmptyState } from '../components/DeliveryEmptyState';
import { DeliveryTeam } from '../components/DeliveryTeam';
import { DeliverySettlementList } from '../components/DeliverySettlementList';
import { DeliveryDriverModal } from '../components/DeliveryDriverModal';
import { DeliveryResetPasswordModal } from '../components/DeliveryResetPasswordModal';
import { DeliveryWalletOverview } from '../components/DeliveryWalletOverview';
import { DeliveryHistoryDetailModal } from '../components/DeliveryHistoryDetailModal';
import { DeliveryHistoryTable } from '../components/DeliveryHistoryTable';
import { useDeliveryHistory } from '../hooks/useDeliveryHistory';
import { useDeliveryAdminDashboard } from '../hooks/useDeliveryAdminDashboard';
import Skeleton from 'react-loading-skeleton';
import { STATUS_LABELS, dateKey, normalizeDeliverySearch, statusClass } from '../utils/delivery-admin-presentation';
import {
  assignDelivery,
  cancelDeliveryAssignment,
  cancelDeliverySettlement,
  createDeliverySettlement,
  getDeliveryCashPendingDetails,
  markDeliverySettlementPaid,
  toggleDeliveryDriver,
} from '../services/delivery-admin.service';
import type {
  DeliveryAssignment,
  DeliveryDriver,
  DeliveryCashPendingItem,
  DeliveryHistoryItem,
} from '../types/delivery-management.types';

type Tab = 'operation' | 'history' | 'drivers' | 'settlements';
type UnassignedScope = 'today' | 'all';
type DeliveryHelpTopic = 'overview' | 'cash' | 'commissions' | 'orders';
type PendingConfirmation =
  | { type: 'cancel-assignment'; assignment: DeliveryAssignment }
  | { type: 'toggle-driver'; driver: DeliveryDriver }
  | { type: 'pay-settlement'; id: string }
  | { type: 'cancel-settlement'; id: string };

const labelClass = 'mb-1.5 block text-[12px] font-medium text-neutral-700';
const compactAction = '!h-9 !rounded-[11px] !px-3 !text-[12px] !font-medium !shadow-none motion-reduce:transition-none';

const UNASSIGNED_SCOPE_OPTIONS = [
  { value: 'today', label: 'Pendientes de hoy' },
  { value: 'all', label: 'Ver días anteriores' },
] as const;

export function DeliveryAdminPage() {
  const { config } = useBusinessConfig();
  const [tab, setTab] = useState<Tab>('operation');
  const includeSettlements = tab === 'settlements';
  const { data, setData, loading, refreshing, settlementsReady, settlementsError, error, hasLoaded, load } = useDeliveryAdminDashboard(includeSettlements);
  const mutationInFlight = useRef(false);
  const [operationQuery, setOperationQuery] = useState('');
  const [driverQuery, setDriverQuery] = useState('');
  const query = tab === 'drivers' ? driverQuery : operationQuery;
  const setQuery = tab === 'drivers' ? setDriverQuery : setOperationQuery;
  const [unassignedScope, setUnassignedScope] = useState<UnassignedScope>('today');
  const [driverModal, setDriverModal] = useState<DeliveryDriver | 'new' | null>(null);
  const [resetDriver, setResetDriver] = useState<DeliveryDriver | null>(null);
  const [driverByOrder, setDriverByOrder] = useState<Record<string, string>>({});
  const [commissionByOrder, setCommissionByOrder] = useState<Record<string, number>>({});
  const [driverByAssignment, setDriverByAssignment] = useState<Record<string, string>>({});
  const [settlementDriver, setSettlementDriver] = useState('');
  const [settlementFrom, setSettlementFrom] = useState(() => dateKey(new Date(), 'America/Argentina/Buenos_Aires').slice(0, 7) + '-01');
  const [settlementTo, setSettlementTo] = useState(() => dateKey(new Date(), 'America/Argentina/Buenos_Aires'));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const history = useDeliveryHistory(tab === 'history');
  const [historyDetail, setHistoryDetail] = useState<DeliveryHistoryItem | null>(null);
  const [helpTopic, setHelpTopic] = useState<DeliveryHelpTopic | null>(null);
  const [cashDetails, setCashDetails] = useState<DeliveryCashPendingItem[] | null>(null);
  const [cashDetailsLoading, setCashDetailsLoading] = useState(false);
  const [cashDetailsError, setCashDetailsError] = useState<string | null>(null);
  const [currentInstant, setCurrentInstant] = useState(() => new Date());

  // La jornada del negocio puede cambiar mientras el panel permanece abierto.
  useEffect(() => {
    const timer = window.setInterval(() => setCurrentInstant(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (helpTopic !== 'cash') return;
    let active = true;
    setCashDetailsLoading(true);
    setCashDetailsError(null);
    void getDeliveryCashPendingDetails()
      .then((items) => { if (active) setCashDetails(items); })
      .catch((error: unknown) => {
        if (active) setCashDetailsError(error instanceof Error ? error.message : 'No se pudo consultar el detalle.');
      })
      .finally(() => { if (active) setCashDetailsLoading(false); });
    return () => { active = false; };
  }, [helpTopic]);

  const activeDrivers = useMemo(() => data.drivers.filter((driver) => driver.active && driver.commissionPercent !== null), [data.drivers]);
  const activeAssignments = useMemo(() => data.assignments.filter((item) => ['assigned', 'accepted', 'picked_up', 'in_transit'].includes(item.status)), [data.assignments]);
  const activeDriverOptions = useMemo(() => activeDrivers.map((driver) => ({ value: driver.id, label: `${driver.fullName} · ${driver.commissionPercent}%` })), [activeDrivers]);
  const allDriverOptions = useMemo(() => data.drivers.map((driver) => ({ value: driver.id, label: `${driver.fullName}${driver.active ? '' : ' · inactivo'}`, disabled: !driver.active })), [data.drivers]);

  const businessTimeZone = config?.timezone ?? 'America/Argentina/Buenos_Aires';
  const deliveryUnassignedOrders = useMemo(
    () => data.unassignedOrders.filter((order) => order.deliveryMethod === 'delivery'),
    [data.unassignedOrders],
  );
  const todayKey = dateKey(currentInstant, businessTimeZone);
  const todayUnassignedOrders = useMemo(
    () => deliveryUnassignedOrders.filter((order) => dateKey(order.createdAt, businessTimeZone) === todayKey),
    [businessTimeZone, deliveryUnassignedOrders, todayKey],
  );
  const olderUnassignedCount = Math.max(0, deliveryUnassignedOrders.length - todayUnassignedOrders.length);
  const scopedOrders = unassignedScope === 'today' ? todayUnassignedOrders : deliveryUnassignedOrders;

  const normalizedQuery = normalizeDeliverySearch(query);
  const filteredOrders = useMemo(() => {
    if (!normalizedQuery) return scopedOrders;
    return scopedOrders.filter((order) => [order.orderCode, order.customerName, order.customerPhone, order.address ?? ''].some((value) => normalizeDeliverySearch(value).includes(normalizedQuery)));
  }, [normalizedQuery, scopedOrders]);
  const filteredAssignments = useMemo(() => {
    if (!normalizedQuery) return activeAssignments;
    return activeAssignments.filter((item) => [item.orderCode, item.customerName, item.customerPhone, item.address ?? '', item.driverName].some((value) => normalizeDeliverySearch(value).includes(normalizedQuery)));
  }, [activeAssignments, normalizedQuery]);
  const filteredDrivers = useMemo(() => {
    if (!normalizedQuery) return data.drivers;
    return data.drivers.filter((driver) => [driver.fullName, driver.email ?? '', driver.phone ?? ''].some((value) => normalizeDeliverySearch(value).includes(normalizedQuery)));
  }, [data.drivers, normalizedQuery]);

  useEffect(() => {
    document.body.classList.add('delivery-wallet-active');
    return () => document.body.classList.remove('delivery-wallet-active');
  }, []);

  function handleOrderDriverChange(orderId: string, driverId: string) {
    setDriverByOrder((current) => ({ ...current, [orderId]: driverId }));
    const driver = activeDrivers.find((item) => item.id === driverId);
    if (driver?.commissionPercent !== null && driver?.commissionPercent !== undefined) {
      setCommissionByOrder((current) => ({ ...current, [orderId]: driver.commissionPercent as number }));
    }
  }

  async function handleAssign(orderId: string, driverId: string, commissionPercent?: number, assignmentId?: string) {
    if (mutationInFlight.current) return;
    const createdAt = assignmentId
      ? data.assignments.find((assignment) => assignment.id === assignmentId)?.orderCreatedAt
      : data.unassignedOrders.find((order) => order.id === orderId)?.createdAt;
    if (!createdAt || dateKey(createdAt, businessTimeZone) !== dateKey(new Date(), businessTimeZone)) {
      return toast.warning('Solo podés asignar pedidos creados hoy. Los anteriores son solo de consulta.');
    }
    if (!driverId) return toast.info('Seleccioná un repartidor.');
    const driver = activeDrivers.find((item) => item.id === driverId);
    const baseCommission = driver?.commissionPercent ?? null;
    const effectiveCommission = commissionPercent ?? baseCommission;

    if (!driver || effectiveCommission === null || effectiveCommission < 0 || effectiveCommission > 100) {
      return toast.warning('La comisión debe estar entre 0% y 100%.');
    }

    const override = baseCommission !== null && Math.abs(effectiveCommission - baseCommission) < 0.005
      ? null
      : effectiveCommission;

    mutationInFlight.current = true;
    const snapshot = data;
    const optimisticId = assignmentId ?? `optimistic:${orderId}`;

    setData((current) => {
      if (assignmentId) {
        const previousAssignment = current.assignments.find((item) => item.id === assignmentId);
        if (!previousAssignment) return current;

        const driverChanged = previousAssignment.driverId !== driverId;
        return {
          ...current,
          assignments: current.assignments.map((item) => item.id === assignmentId
            ? {
                ...item,
                driverId,
                driverName: driver.fullName,
                commissionPercent: effectiveCommission,
                commissionAmount: item.deliveryFee * effectiveCommission / 100,
              }
            : item),
          drivers: driverChanged
            ? current.drivers.map((item) => {
                if (item.id === previousAssignment.driverId) {
                  return { ...item, activeAssignments: Math.max(0, item.activeAssignments - 1) };
                }
                if (item.id === driverId) {
                  return { ...item, activeAssignments: item.activeAssignments + 1 };
                }
                return item;
              })
            : current.drivers,
        };
      }

      const order = current.unassignedOrders.find((item) => item.id === orderId);
      if (!order || order.deliveryMethod !== 'delivery') return current;

      const optimisticAssignment: DeliveryAssignment = {
        id: optimisticId,
        orderId: order.id,
        orderCode: order.orderCode,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        address: order.address,
        mapsUrl: order.mapsUrl,
        distanceKm: order.distanceKm,
        routeDistanceKm: order.routeDistanceKm,
        straightDistanceKm: order.straightDistanceKm,
        routeDurationSeconds: order.routeDurationSeconds,
        routeProvider: order.routeProvider,
        travelMode: order.travelMode,
        routeVia: order.routeVia,
        orderTotal: order.total,
        paymentMethod: order.paymentMethod,
        driverId,
        driverName: driver.fullName,
        status: 'assigned',
        deliveryFee: order.deliveryCost,
        commissionPercent: effectiveCommission,
        commissionAmount: order.deliveryCost * effectiveCommission / 100,
        cashToCollect: order.paymentMethod === 'efectivo' ? order.total : 0,
        assignedAt: new Date().toISOString(),
        acceptedAt: null,
        pickedUpAt: null,
        inTransitAt: null,
        deliveredAt: null,
      };

      return {
        ...current,
        unassignedOrders: current.unassignedOrders.filter((item) => item.id !== orderId),
        assignments: [optimisticAssignment, ...current.assignments],
        drivers: current.drivers.map((item) => item.id === driverId
          ? { ...item, activeAssignments: item.activeAssignments + 1 }
          : item),
        summary: {
          ...current.summary,
          unassignedOrders: Math.max(0, current.summary.unassignedOrders - 1),
          activeAssignments: current.summary.activeAssignments + 1,
        },
      };
    });

    setBusyId(assignmentId ?? orderId);

    try {
      const savedAssignmentId = await assignDelivery(
        orderId,
        driverId,
        override,
        assignmentId ? 'Reasignación desde panel de delivery' : undefined,
      );

      if (!savedAssignmentId) throw new Error('La base de datos no confirmó la asignación.');

      toast.success(assignmentId ? 'Pedido reasignado.' : 'Pedido asignado.');
      setDriverByOrder((current) => {
        const next = { ...current };
        delete next[orderId];
        return next;
      });
      setCommissionByOrder((current) => {
        const next = { ...current };
        delete next[orderId];
        return next;
      });

      await load(true);
    } catch (error) {
      setData(snapshot);
      toast.error(error instanceof Error ? error.message : 'No se pudo asignar el pedido.');
      await load(true);
    } finally {
      mutationInFlight.current = false;
      setBusyId(null);
    }
  }

  async function executeConfirmation() {
    if (!pendingConfirmation || mutationInFlight.current) return;
    mutationInFlight.current = true;
    const action = pendingConfirmation;
    const actionId = action.type === 'cancel-assignment' ? action.assignment.id : action.type === 'toggle-driver' ? action.driver.id : action.id;
    setBusyId(actionId);
    try {
      if (action.type === 'cancel-assignment') {
        await cancelDeliveryAssignment(action.assignment.id, 'Desasignado desde administración');
        toast.success('Asignación cancelada.');
      } else if (action.type === 'toggle-driver') {
        await toggleDeliveryDriver(action.driver.id, !action.driver.active);
        toast.success(action.driver.active ? 'Repartidor desactivado.' : 'Repartidor activado.');
      } else if (action.type === 'pay-settlement') {
        await markDeliverySettlementPaid(action.id);
        toast.success('Liquidación cerrada como pagada.');
      } else {
        await cancelDeliverySettlement(action.id);
        toast.success('Liquidación cancelada.');
      }
      setPendingConfirmation(null);
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo completar la operación.');
    } finally {
      mutationInFlight.current = false;
      setBusyId(null);
    }
  }

  async function handleCreateSettlement() {
    if (mutationInFlight.current) return;
    if (!settlementDriver) return toast.info('Seleccioná un repartidor.');
    if (!settlementFrom || !settlementTo || settlementFrom > settlementTo || settlementTo > todayKey) return toast.warning('Revisá el período: la fecha desde debe ser anterior o igual a la fecha hasta, y no puede superar hoy.');
    mutationInFlight.current = true;
    setBusyId('settlement-create');
    try {
      await createDeliverySettlement(settlementDriver, settlementFrom, settlementTo);
      toast.success('Liquidación generada en borrador.');
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo generar la liquidación.');
    } finally {
      mutationInFlight.current = false;
      setBusyId(null);
    }
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'operation', label: 'Operación' },
    { id: 'history', label: 'Historial' },
    { id: 'drivers', label: 'Repartidores' },
    { id: 'settlements', label: 'Liquidaciones' },
  ];

  const emptyOrdersMessage = normalizedQuery
    ? 'No hay pedidos que coincidan con la búsqueda.'
    : unassignedScope === 'today'
      ? 'No hay pedidos delivery sin asignar para hoy.'
      : 'No hay pedidos delivery pendientes de asignación.';

  const confirmCopy = pendingConfirmation?.type === 'cancel-assignment'
    ? { title: 'Quitar asignación', description: `El pedido ${pendingConfirmation.assignment.orderCode} volverá a la cola sin asignar. El historial de la asignación anterior se conservará.`, label: 'Quitar asignación', tone: 'danger' as const }
    : pendingConfirmation?.type === 'toggle-driver'
      ? { title: pendingConfirmation.driver.active ? 'Desactivar repartidor' : 'Activar repartidor', description: `${pendingConfirmation.driver.fullName} ${pendingConfirmation.driver.active ? 'dejará de estar disponible para nuevas asignaciones' : 'volverá a estar disponible para nuevas asignaciones'}.`, label: pendingConfirmation.driver.active ? 'Desactivar' : 'Activar', tone: pendingConfirmation.driver.active ? 'danger' as const : 'default' as const }
      : pendingConfirmation?.type === 'pay-settlement'
        ? { title: 'Confirmar liquidación', description: 'La liquidación quedará cerrada como pagada y conciliada. Esta acción no modifica los pedidos históricos.', label: 'Confirmar pago', tone: 'default' as const }
        : { title: 'Cancelar liquidación', description: 'El borrador se cancelará y sus entregas volverán a quedar disponibles para una liquidación posterior.', label: 'Cancelar liquidación', tone: 'danger' as const };

  return (
    <div className="delivery-wallet min-w-0 pb-8">
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-.045em] text-neutral-950 sm:text-[34px]">Repartos y movimientos</h1>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHelpTopic('overview')}
            className="inline-flex h-9 items-center gap-1.5 rounded-[11px] px-2.5 text-[12px] font-medium text-neutral-600 transition-colors duration-200 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-central-orange"
            aria-label="Cómo funciona el reparto y sus saldos"
          >
            <CircleHelp size={17} /> Ayuda
          </button>
          <Button
            variant="secondary"
            size="sm"
            className="!h-9 !rounded-[11px] !border-neutral-200 !px-3 !text-[12px] !font-medium !shadow-none"
            onClick={() => {
              void load(true);
              if (tab === 'history') void history.reload(true);
            }}
            disabled={refreshing || (tab === 'history' && history.loading)}
          >
            <RefreshCw size={14} className={refreshing || (tab === 'history' && history.loading) ? 'animate-spin' : ''} />
            Actualizar
          </Button>
          <Button variant="dark" size="sm" className="!h-9 !rounded-[11px] !px-3 !text-[12px] !font-semibold !shadow-none" disabled={Boolean(busyId)} onClick={() => setDriverModal('new')}>
            <UserPlus size={14} /> Nuevo repartidor
          </Button>
        </div>
      </div>

      {loading ? <DeliveryAdminSkeleton /> : !hasLoaded && error ? (
        <section role="alert" className="rounded-[20px] border border-neutral-200 bg-white p-8 text-center"><p className="font-medium text-neutral-900">No se pudo cargar el módulo de delivery.</p><p className="mt-2 text-sm text-neutral-600">{error}</p><Button size="sm" variant="secondary" className="mt-4" onClick={() => void load()}>Reintentar</Button></section>
      ) : (
        <>
          <DeliveryWalletOverview
            cashPending={data.summary.cashPending}
            pendingCommission={data.summary.pendingCommission}
            onExplainCash={() => setHelpTopic('cash')}
            onExplainCommissions={() => setHelpTopic('commissions')}
          />

          <section aria-label="Estado operativo" className="mt-4 grid min-w-0 overflow-hidden rounded-2xl border border-neutral-200/80 bg-white sm:grid-cols-3">
            <DeliveryMetricCard
              icon={PackageCheck}
              label="Pendientes hoy"
              value={String(todayUnassignedOrders.length)}
              detail={olderUnassignedCount > 0
                ? `${olderUnassignedCount} de otros días · solo consulta`
                : 'Disponibles para asignar'}
            />
            <DeliveryMetricCard icon={Truck} label="En camino y asignados" value={String(data.summary.activeAssignments)} detail="Repartos abiertos" />
            <DeliveryMetricCard icon={Users} label="Repartidores activos" value={String(data.summary.activeDrivers)} detail="Disponibles para recibir pedidos" />
          </section>

          <section aria-label="Navegación de delivery" className="mb-5 mt-8 min-w-0 space-y-3">
            <h2 className="text-[21px] font-semibold tracking-[-.035em] text-neutral-950">Actividad de delivery</h2>
            <div role="tablist" aria-label="Secciones de delivery" className={adminTabListClass}>
              {tabs.map(({ id, label }, index) => (
                <button
                  key={id}
                  id={`delivery-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  aria-controls="delivery-tab-panel"
                  tabIndex={tab === id ? 0 : -1}
                  onClick={() => setTab(id)}
                  onKeyDown={(event) => {
                    const nextIndex = event.key === 'ArrowRight' ? (index + 1) % tabs.length
                      : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length
                        : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
                    if (nextIndex < 0) return;
                    event.preventDefault();
                    const next = tabs[nextIndex].id;
                    setTab(next);
                    document.getElementById(`delivery-tab-${next}`)?.focus();
                  }}
                  className={adminTabClass(tab === id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <div id="delivery-tab-panel" role="tabpanel" aria-labelledby={`delivery-tab-${tab}`} className="min-w-0">
          {tab === 'operation' || tab === 'drivers' ? (
            <div className="mb-5 flex max-w-[450px] items-center gap-2 rounded-[12px] border border-neutral-200/80 bg-white px-3 transition-colors duration-200 focus-within:border-central-orange/40 focus-within:ring-2 focus-within:ring-central-orange/10">
              <Search size={16} className="shrink-0 text-neutral-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={tab === 'operation' ? 'Buscar pedido, cliente, teléfono o dirección…' : 'Buscar repartidor, email o teléfono…'}
                className="h-9 min-w-0 flex-1 bg-transparent text-[12px] font-normal outline-none placeholder:text-neutral-400"
              />
            </div>
          ) : null}

          {tab === 'operation' ? (
            <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-2">
              <section className="min-w-0 rounded-2xl border border-neutral-200/80 bg-white p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-[15px] font-semibold text-neutral-900"><Package size={17} className="text-neutral-500" /> Pedidos sin asignar <span className="text-[12px] font-medium tabular-nums text-neutral-500">{filteredOrders.length}</span></h2>
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="w-40 sm:w-44">
                      <Select
                        variant="light"
                        value={unassignedScope}
                        options={UNASSIGNED_SCOPE_OPTIONS}
                        onValueChange={(value) => setUnassignedScope(value as UnassignedScope)}
                        aria-label="Período de pedidos sin asignar"
                        className="!h-9 !rounded-[10px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px] !shadow-none"
                      />
                    </div>
                  </div>
                </div>
                {olderUnassignedCount > 0 ? (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-y border-neutral-100 py-3 text-[12px]">
                    <button type="button" onClick={() => setHelpTopic('orders')} className="inline-flex items-center gap-2 text-left text-neutral-600 hover:text-central-orange focus-visible:outline-2 focus-visible:outline-central-orange"><CircleHelp size={15} className="shrink-0"/> {olderUnassignedCount} pedidos de días anteriores · solo consulta</button>
                    <button type="button" onClick={() => setUnassignedScope(unassignedScope === 'today' ? 'all' : 'today')} className="min-h-8 font-medium text-central-ember hover:underline focus-visible:outline-2 focus-visible:outline-central-orange">{unassignedScope === 'today' ? 'Ver anteriores' : 'Volver a hoy'}</button>
                  </div>
                ) : null}
                <div className="min-h-[220px] divide-y divide-neutral-100">
                  {filteredOrders.length === 0 ? <DeliveryEmptyState icon={Package} title={emptyOrdersMessage} description={normalizedQuery ? 'Probá con otro término de búsqueda.' : unassignedScope === 'today' ? 'Los nuevos pedidos para envío aparecerán acá.' : undefined}/> : filteredOrders.map((order) => {
                    const selectedDriverId = driverByOrder[order.id] ?? '';
                    const selectedDriver = activeDrivers.find((driver) => driver.id === selectedDriverId);
                    const commissionPercent = commissionByOrder[order.id] ?? selectedDriver?.commissionPercent ?? 0;
                    const isCustomCommission = Boolean(selectedDriver && selectedDriver.commissionPercent !== null && Math.abs(commissionPercent - selectedDriver.commissionPercent) >= 0.005);
                    const commissionAmount = order.deliveryCost * commissionPercent / 100;
                    const canAssign = dateKey(order.createdAt, businessTimeZone) === todayKey;

                    return (
                      <article key={order.id} className="py-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words font-semibold text-central-carbon">{order.orderCode} · {order.customerName}</p>
                            <p className="mt-1 break-words text-xs leading-5 text-neutral-500">{order.address || 'Dirección sin texto'} · {order.distanceKm?.toFixed(1) ?? '—'} km</p>
                            {unassignedScope === 'all' ? <p className="mt-1 text-[11px] text-neutral-400">Creado {formatDateTime(order.createdAt)}</p> : null}
                          </div>
                          <div className="text-right"><p className="font-semibold">{formatCurrency(order.total)}</p><p className="text-xs text-neutral-500">Envío {formatCurrency(order.deliveryCost)}</p></div>
                        </div>

                        {canAssign ? (
                          <>
                        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_100px_auto]">
                          <SearchableSelect
                            value={selectedDriverId}
                            options={activeDriverOptions}
                            onValueChange={(value) => handleOrderDriverChange(order.id, value)}
                            placeholder="Seleccionar repartidor"
                            searchPlaceholder="Buscar repartidor…"
                            emptyMessage="No hay repartidores activos."
                            aria-label={`Repartidor para ${order.orderCode}`}
                            className="!rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px] !shadow-none"
                          />
                          <label className="relative block">
                            <span className="sr-only">Comisión para este pedido</span>
                            <NumericInput
                              kind="decimal" maxDecimals={2} min={0} max={100}
                              disabled={!selectedDriver}
                              value={selectedDriver ? commissionPercent : undefined}
                              onValueChange={(value) => setCommissionByOrder((current) => ({ ...current, [order.id]: value ?? 0 }))}
                              className="h-10 w-full rounded-[11px] border border-neutral-200/80 bg-[#f7f7f9] px-3 pr-8 text-[12px] font-medium text-neutral-900 outline-none transition focus:border-central-orange/40 focus:ring-2 focus:ring-central-orange/10 disabled:bg-neutral-50 disabled:text-neutral-300"
                              placeholder="%"
                            />
                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-400">%</span>
                          </label>
                          <Button size="sm" className={compactAction} onClick={() => void handleAssign(order.id, selectedDriverId, commissionPercent)} disabled={Boolean(busyId) || !selectedDriver}>Asignar</Button>
                        </div>

                        {selectedDriver ? (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                            <span className="text-neutral-500">
                              Base {selectedDriver.commissionPercent}% {isCustomCommission ? '· comisión personalizada' : '· comisión base'}
                            </span>
                            <span className="font-semibold text-emerald-700">Recibe {formatCurrency(commissionAmount)}</span>
                          </div>
                        ) : null}
                          </>
                        ) : (
                          <div className="mt-3 flex items-center gap-2 border-t border-neutral-100 pt-3 text-[11px] leading-5 text-neutral-500">
                            <History size={15} className="shrink-0" />
                            Pedido anterior · disponible para consulta, no para asignar.
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>

              <section className="min-w-0 rounded-2xl border border-neutral-200/80 bg-white p-4 sm:p-5">
                <div className="mb-4 flex min-h-9 items-center"><h2 className="flex items-center gap-2 text-[15px] font-semibold text-neutral-900"><Route size={17} className="text-neutral-500"/> Repartos en curso <span className="text-[12px] font-medium tabular-nums text-neutral-500">{filteredAssignments.length}</span></h2></div>
                <div className="min-h-[220px] divide-y divide-neutral-100">
                  {filteredAssignments.length === 0 ? <DeliveryEmptyState icon={Route} title={normalizedQuery ? 'No hay repartos que coincidan' : 'No hay repartos en curso'} description={normalizedQuery ? 'Probá con otro término de búsqueda.' : 'Cuando asignes un pedido, podrás seguir su estado desde acá.'}/> : filteredAssignments.map((item) => {
                    const canReassign = Boolean(item.orderCreatedAt && dateKey(item.orderCreatedAt, businessTimeZone) === todayKey);
                    return (
                    <article key={item.id} className="py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2"><p className="break-words font-semibold text-central-carbon">{item.orderCode} · {item.customerName}</p><span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusClass(item.status)}`}>{STATUS_LABELS[item.status]}</span></div>
                          <p className="mt-1 text-xs text-neutral-500">{item.driverName} · comisión {formatCurrency(item.commissionAmount)} ({item.commissionPercent}%)</p>
                        </div>
                        <div className="text-right"><p className="text-sm font-semibold">{item.paymentMethod === 'efectivo' ? `Cobrar ${formatCurrency(item.cashToCollect)}` : 'Transferencia'}</p><p className="text-xs text-neutral-500">Asignado {formatDateTime(item.assignedAt)}</p></div>
                      </div>
                      {canReassign ? (
                      <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                        <SearchableSelect
                          value={driverByAssignment[item.id] ?? item.driverId}
                          options={activeDriverOptions}
                          onValueChange={(value) => setDriverByAssignment((current) => ({ ...current, [item.id]: value }))}
                          searchPlaceholder="Buscar repartidor…"
                          aria-label={`Reasignar ${item.orderCode}`}
                          className="!rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px] !shadow-none"
                        />
                        <Button size="sm" className={compactAction} variant="secondary" onClick={() => void handleAssign(item.orderId, driverByAssignment[item.id] ?? item.driverId, undefined, item.id)} disabled={Boolean(busyId)}><RotateCcw size={14} /> Reasignar</Button>
                        <Button size="sm" className={compactAction} variant="danger" onClick={() => setPendingConfirmation({ type: 'cancel-assignment', assignment: item })} disabled={Boolean(busyId)}>Quitar</Button>
                      </div>
                      ) : (
                        <p className="mt-3 flex items-center gap-2 border-t border-neutral-100 pt-3 text-[11px] leading-5 text-neutral-500">
                          <History size={15} className="shrink-0" />
                          Pedido de otro día · no se puede reasignar desde el panel.
                        </p>
                      )}
                    </article>
                  );})}
                </div>
              </section>
            </div>
          ) : null}


          {tab === 'history' ? (
            <DeliveryHistoryTable rows={history.rows} total={history.total} page={history.page} loading={history.loading} error={history.error}
              filters={history.filters} onFilters={history.setFilters} onPage={history.setPage} onDetail={setHistoryDetail} onRetry={() => void history.reload()} />
          ) : null}

          {tab === 'drivers' ? (
            <DeliveryTeam drivers={filteredDrivers} total={data.drivers.length} busy={Boolean(busyId)} onEdit={setDriverModal} onPassword={setResetDriver} onToggle={(driver) => setPendingConfirmation({ type: 'toggle-driver', driver })}/>
          ) : null}

          {tab === 'settlements' ? (
            <div className="grid items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
              <section className="rounded-2xl border border-neutral-200/80 bg-white p-4 sm:p-5">
                <h2 className="mb-5 text-[15px] font-semibold text-neutral-900">Nueva liquidación</h2>
                <div className="space-y-4">
                  <div><span className={labelClass}>Repartidor</span><SearchableSelect aria-label="Repartidor de la liquidación" value={settlementDriver} options={allDriverOptions} onValueChange={setSettlementDriver} placeholder="Seleccionar repartidor" searchPlaceholder="Buscar repartidor…" className="!rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px] !shadow-none" /></div>
                  <div>
                    <span className={labelClass}>Desde</span>
                    <DatePickerField value={settlementFrom} onChange={setSettlementFrom} maxDate={settlementTo && settlementTo < todayKey ? settlementTo : todayKey} allowClear={false} ariaLabel="Fecha desde de la liquidación" className="!rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px]" />
                  </div>
                  <div>
                    <span className={labelClass}>Hasta</span>
                    <DatePickerField value={settlementTo} onChange={setSettlementTo} minDate={settlementFrom || undefined} maxDate={todayKey} allowClear={false} ariaLabel="Fecha hasta de la liquidación" className="!rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px]" />
                  </div>
                  <p className="text-[12px] leading-5 text-neutral-500">Se incluyen las entregas finalizadas del período que aún no estén en otra liquidación.</p>
                  <Button className={compactAction + ' w-full'} onClick={() => void handleCreateSettlement()} disabled={Boolean(busyId)}><WalletCards size={15} /> Generar borrador</Button>
                </div>
                <div className="mt-4 border-t border-neutral-100 pt-4 text-[12px] leading-5 text-neutral-600"><p className="font-medium text-neutral-900">Cómo se calcula el saldo</p><p className="mt-1">Comisión menos efectivo cobrado. Un saldo negativo indica efectivo a rendir al negocio; uno positivo, importe a favor del repartidor.</p></div>
              </section>

              <DeliverySettlementList items={data.settlements} ready={settlementsReady} error={settlementsError} busy={Boolean(busyId)} timeZone={businessTimeZone} onRetry={() => void load(true)} onCancel={(id) => setPendingConfirmation({ type: 'cancel-settlement', id })} onPay={(id) => setPendingConfirmation({ type: 'pay-settlement', id })}/>
            </div>
          ) : null}
          </div>
        </>
      )}


      <DeliveryHistoryDetailModal detail={historyDetail} onClose={() => setHistoryDetail(null)} />

      <Modal
        open={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
        title={helpTopic === 'cash'
          ? 'Efectivo pendiente de rendición'
          : helpTopic === 'commissions'
            ? 'Cómo funcionan las comisiones'
            : helpTopic === 'orders'
              ? 'Pedidos de hoy y anteriores'
              : 'Cómo funciona el reparto'}
        size="md"
        theme="light"
        panelClassName="!rounded-[20px]"
      >
        {helpTopic === 'cash' ? (
          <div className="space-y-4 text-[13px] leading-6 text-neutral-600">
            <p>Es el <strong className="text-neutral-900">importe total de los pedidos entregados y cobrados en efectivo</strong> que todavía no figuran en una liquidación pagada. Puede incluir entregas de meses anteriores.</p>
            <div className="flex flex-wrap items-end justify-between gap-2 border-y border-neutral-100 py-3">
              <span className="text-[12px] text-neutral-500">Total pendiente de rendición</span>
              <strong className="text-[23px] font-semibold tracking-[-.035em] text-neutral-950">{formatCurrency(data.summary.cashPending)}</strong>
            </div>
            <div>
              <h3 className="mb-1 text-[13px] font-semibold text-neutral-900">Pedidos que forman este saldo</h3>
              {cashDetailsLoading ? (
                <div role="status" aria-label="Consultando entregas pendientes" className="space-y-2">{Array.from({ length: 3 }, (_, index) => <div key={index} className="flex justify-between gap-3 py-2"><div className="flex-1"><Skeleton width="50%" height={13}/><Skeleton width="80%" height={11}/></div><Skeleton width={76} height={16}/></div>)}</div>
              ) : cashDetailsError ? (
                <p role="alert" className="py-3 text-[12px] text-red-600">No se pudo consultar el detalle: {cashDetailsError}</p>
              ) : cashDetails?.length ? (
                <div className="custom-scrollbar max-h-[39vh] divide-y divide-neutral-100 overflow-y-auto">
                  {cashDetails.map((item, index) => (
                    <div key={`${item.orderCode}-${index}`} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="break-words text-[12px] font-semibold text-neutral-900">{item.orderCode}</p>
                        <p className="mt-0.5 text-[11px] leading-5 text-neutral-500">{item.driverName} · {formatDateTime(item.deliveredAt)}</p>
                      </div>
                      <strong className="shrink-0 text-[13px] font-semibold tabular-nums text-neutral-900">{formatCurrency(item.cashAmount)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-3 text-[12px] text-neutral-500">No hay entregas en efectivo pendientes de liquidación.</p>
              )}
            </div>
            <p className="text-[11px] leading-5 text-neutral-500">Este monto es <strong>bruto</strong>: no se descuentan las comisiones del repartidor en esta tarjeta. Se concilia al cerrar la liquidación correspondiente.</p>
            <Button size="sm" variant="secondary" className="w-full sm:w-auto" onClick={() => { setHelpTopic(null); setTab('settlements'); }}>
              <WalletCards size={15} /> Ver liquidaciones
            </Button>
          </div>
        ) : helpTopic === 'commissions' ? (
          <div className="space-y-3 text-[13px] leading-6 text-neutral-600">
            <p>Son las comisiones de <strong className="text-neutral-900">entregas completadas</strong> que todavía no tienen una liquidación pagada. También pueden acumularse de días anteriores.</p>
            <p>La comisión se calcula sobre <strong className="text-neutral-900">el costo de envío</strong>, no sobre el total del pedido, aplicando el porcentaje asignado al repartidor.</p>
            <p>Ejemplo: envío de $2.000 con comisión del 30 % = $600 para el repartidor.</p>
            <div className="border-t border-neutral-100 pt-3 text-[12px] text-neutral-500">En Liquidaciones se registra la conciliación del efectivo y las comisiones. El saldo neto es comisión menos efectivo cobrado.</div>
            <Button size="sm" variant="secondary" className="w-full sm:w-auto" onClick={() => { setHelpTopic(null); setTab('settlements'); }}>
              <WalletCards size={15} /> Ir a liquidaciones
            </Button>
          </div>
        ) : helpTopic === 'orders' ? (
          <div className="space-y-3 text-[13px] leading-6 text-neutral-600">
            <p>Solo los pedidos de delivery <strong className="text-neutral-900">creados durante el día actual del negocio</strong> se pueden asignar o reasignar.</p>
            <p>Los pedidos de otras fechas siguen visibles al seleccionar «Ver días anteriores», pero ya no tienen botones de asignación.</p>
            <p>La fecha se determina según la zona horaria del local, no según la hora configurada en el celular.</p>
            <p className="border-t border-neutral-100 pt-3 text-[12px] text-neutral-500">El historial de repartos y las liquidaciones anteriores no se eliminan ni cambian con esta regla.</p>
          </div>
        ) : helpTopic === 'overview' ? (
          <div className="space-y-4 text-[13px] leading-6 text-neutral-600">
            <p><strong className="text-neutral-900">Pedidos:</strong> se asignan únicamente los que se crearon hoy. Los de otros días quedan disponibles para consulta.</p>
            <p><strong className="text-neutral-900">Repartos en curso:</strong> pedidos ya asignados, aceptados, retirados o en camino.</p>
            <p><strong className="text-neutral-900">Efectivo pendiente:</strong> pedidos entregados en efectivo sin liquidación pagada; no es una cifra exclusiva de hoy.</p>
            <p><strong className="text-neutral-900">Comisiones:</strong> importe calculado sobre el costo del envío, pendiente de liquidar.</p>
            <button type="button" onClick={() => setHelpTopic('cash')} className="flex min-h-10 items-center gap-2 text-[12px] font-semibold text-central-orange hover:underline">
              <CircleHelp size={16} /> Ver detalle del efectivo pendiente
            </button>
          </div>
        ) : null}
      </Modal>

      {driverModal ? <DeliveryDriverModal driver={driverModal === 'new' ? undefined : driverModal} onClose={() => setDriverModal(null)} onSaved={() => void load(true)} /> : null}

      {resetDriver ? <DeliveryResetPasswordModal driver={resetDriver} onClose={() => setResetDriver(null)} /> : null}

      <ConfirmDialog
        open={Boolean(pendingConfirmation)}
        title={confirmCopy.title}
        description={confirmCopy.description}
        confirmLabel={confirmCopy.label}
        tone={confirmCopy.tone}
        theme="light"
        isLoading={Boolean(pendingConfirmation && busyId)}
        onConfirm={executeConfirmation}
        onCancel={() => { if (!mutationInFlight.current) setPendingConfirmation(null); }}
      />
    </div>
  );
}

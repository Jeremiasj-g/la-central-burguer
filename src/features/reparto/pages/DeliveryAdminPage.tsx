'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  CircleHelp,
  Edit3,
  ExternalLink,
  History,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Route,
  Search,
  ShieldCheck,
  Truck,
  UserPlus,
  Users,
  WalletCards,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useBusinessConfig } from '@/features/configuracion/hooks/useBusinessConfig';
import { formatRouteDuration } from '@/features/delivery/utils/delivery.utils';
import { Button } from '@/shared/components/ui/Button';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { DatePickerField } from '@/shared/components/ui/DatePickerField';
import { Modal } from '@/shared/components/ui/Modal';
import { PasswordInput } from '@/shared/components/ui/PasswordInput';
import { SearchableSelect } from '@/shared/components/ui/SearchableSelect';
import { Select } from '@/shared/components/ui/Select';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import { DeliveryAdminSkeleton } from '../components/DeliveryAdminSkeleton';
import { DeliveryMetricCard } from '../components/DeliveryMetricCard';
import { DeliveryDriverModal } from '../components/DeliveryDriverModal';
import { DeliveryWalletOverview } from '../components/DeliveryWalletOverview';
import { DeliveryHistoryDetailModal } from '../components/DeliveryHistoryDetailModal';
import { DeliveryHistoryTable } from '../components/DeliveryHistoryTable';
import { useDeliveryHistory } from '../hooks/useDeliveryHistory';
import { STATUS_LABELS, dateKey, normalizeDeliverySearch, statusClass } from '../utils/delivery-admin-presentation';
import {
  assignDelivery,
  cancelDeliveryAssignment,
  cancelDeliverySettlement,
  createDeliverySettlement,
  getDeliveryAdminDashboard,
  getDeliveryCashPendingDetails,
  markDeliverySettlementPaid,
  resetDeliveryDriverPassword,
  subscribeToDeliveryOrders,
  toggleDeliveryDriver,
} from '../services/delivery-admin.service';
import type {
  DeliveryAdminDashboard,
  DeliveryAssignment,
  DeliveryAssignmentStatus,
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

const EMPTY: DeliveryAdminDashboard = {
  summary: { unassignedOrders: 0, activeAssignments: 0, activeDrivers: 0, pendingCommission: 0, cashPending: 0 },
  drivers: [],
  unassignedOrders: [],
  assignments: [],
  settlements: [],
};

const fieldClass = 'h-10 w-full rounded-[11px] border border-neutral-200/70 bg-[#f7f7f9] px-3 text-[13px] font-normal text-neutral-900 outline-none transition duration-200 focus:border-central-orange/40 focus:bg-white focus:ring-2 focus:ring-central-orange/10';
const labelClass = 'mb-1.5 block text-[11px] font-medium text-neutral-500';

const UNASSIGNED_SCOPE_OPTIONS = [
  { value: 'today', label: 'Pendientes de hoy' },
  { value: 'all', label: 'Ver días anteriores' },
] as const;

export function DeliveryAdminPage() {
  const { config } = useBusinessConfig();
  const [data, setData] = useState<DeliveryAdminDashboard>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('operation');
  const includeSettlements = tab === 'settlements';
  const dashboardRequest = useRef(0);
  const [settlementsReady, setSettlementsReady] = useState(false);
  const [settlementsError, setSettlementsError] = useState<string | null>(null);
  const [operationQuery, setOperationQuery] = useState('');
  const [driverQuery, setDriverQuery] = useState('');
  const query = tab === 'drivers' ? driverQuery : operationQuery;
  const setQuery = tab === 'drivers' ? setDriverQuery : setOperationQuery;
  const [unassignedScope, setUnassignedScope] = useState<UnassignedScope>('today');
  const [driverModal, setDriverModal] = useState<DeliveryDriver | 'new' | null>(null);
  const [resetDriver, setResetDriver] = useState<DeliveryDriver | null>(null);
  const [newPassword, setNewPassword] = useState('');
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

  const load = useCallback(async (background = false) => {
    const request = ++dashboardRequest.current;
    background ? setRefreshing(true) : setLoading(true);
    if (includeSettlements) setSettlementsError(null);
    else setSettlementsReady(false);
    try {
      const next = await getDeliveryAdminDashboard(includeSettlements);
      if (request !== dashboardRequest.current) return;
      setData(next);
      setSettlementsReady(includeSettlements);
    } catch (error) {
      if (request !== dashboardRequest.current) return;
      const message = error instanceof Error ? error.message : 'No se pudo cargar el módulo de delivery.';
      if (includeSettlements) setSettlementsError(message);
      toast.error(message);
    } finally {
      if (request === dashboardRequest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [includeSettlements]);


  useEffect(() => {
    document.body.classList.add('delivery-wallet-active');
    return () => document.body.classList.remove('delivery-wallet-active');
  }, []);

  useEffect(() => {
    void load(true);
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToDeliveryOrders(() => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => void load(true), 150);
    });

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      dashboardRequest.current += 1;
      unsubscribe();
    };
  }, [load]);

  function handleOrderDriverChange(orderId: string, driverId: string) {
    setDriverByOrder((current) => ({ ...current, [orderId]: driverId }));
    const driver = activeDrivers.find((item) => item.id === driverId);
    if (driver?.commissionPercent !== null && driver?.commissionPercent !== undefined) {
      setCommissionByOrder((current) => ({ ...current, [orderId]: driver.commissionPercent as number }));
    }
  }

  async function handleAssign(orderId: string, driverId: string, commissionPercent?: number, assignmentId?: string) {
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

      void load(true);
    } catch (error) {
      setData(snapshot);
      toast.error(error instanceof Error ? error.message : 'No se pudo asignar el pedido.');
      void load(true);
    } finally {
      setBusyId(null);
    }
  }

  async function executeConfirmation() {
    if (!pendingConfirmation) return;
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
      setBusyId(null);
    }
  }

  async function handleResetPassword() {
    if (!resetDriver) return;
    if (newPassword.length < 8) return toast.warning('La contraseña debe tener al menos 8 caracteres.');
    setBusyId(resetDriver.id);
    try {
      await resetDeliveryDriverPassword(resetDriver.id, newPassword);
      toast.success('Contraseña actualizada.');
      setResetDriver(null);
      setNewPassword('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateSettlement() {
    if (!settlementDriver) return toast.info('Seleccioná un repartidor.');
    if (!settlementFrom || !settlementTo || settlementFrom > settlementTo || settlementTo > todayKey) return toast.warning('Revisá el período seleccionado.');
    setBusyId('settlement-create');
    try {
      await createDeliverySettlement(settlementDriver, settlementFrom, settlementTo);
      toast.success('Liquidación generada en borrador.');
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo generar la liquidación.');
    } finally {
      setBusyId(null);
    }
  }

  const tabs: Array<{ id: Tab; label: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'operation', label: 'Operación', icon: Route },
    { id: 'history', label: 'Historial', icon: History },
    { id: 'drivers', label: 'Repartidores', icon: Users },
    { id: 'settlements', label: 'Liquidaciones', icon: WalletCards },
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
          <Button variant="dark" size="sm" className="!h-9 !rounded-[11px] !px-3 !text-[12px] !font-semibold !shadow-none" onClick={() => setDriverModal('new')}>
            <UserPlus size={14} /> Nuevo repartidor
          </Button>
        </div>
      </div>

      {loading ? <DeliveryAdminSkeleton /> : (
        <>
          <DeliveryWalletOverview
            cashPending={data.summary.cashPending}
            pendingCommission={data.summary.pendingCommission}
            onExplainCash={() => setHelpTopic('cash')}
            onExplainCommissions={() => setHelpTopic('commissions')}
          />

          <section aria-label="Estado operativo" className="mt-4 grid min-w-0 overflow-hidden rounded-[20px] border border-neutral-200/70 bg-white shadow-soft sm:grid-cols-3">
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

          <section aria-label="Navegación de delivery" className="mb-5 mt-8 flex min-w-0 flex-col justify-between gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-[21px] font-semibold tracking-[-.035em] text-neutral-950">Actividad de delivery</h2>
            </div>
            <div className="flex min-w-0 max-w-full overflow-x-auto border-b border-[#D1D5DB]">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                  className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-[12px] font-medium transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-central-orange ${tab === id ? 'border-central-orange text-neutral-950' : 'border-transparent text-neutral-500 hover:text-neutral-900'}`}
                >
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>
          </section>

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
            <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)]">
              <section className="min-w-0 rounded-[20px] border border-neutral-200/70 bg-white p-4 shadow-soft sm:p-5">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-central-carbon">Pedidos sin asignar</h2>
                    <p className="mt-1 text-xs text-neutral-500">Solo los pedidos creados hoy pueden asignarse.</p>
                    {olderUnassignedCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setHelpTopic('orders')}
                        className="mt-2 inline-flex min-h-8 items-center gap-1.5 text-left text-[11px] font-medium text-neutral-500 underline-offset-2 hover:text-central-orange hover:underline"
                      >
                        <CircleHelp size={14} /> {olderUnassignedCount} de días anteriores (solo consulta)
                      </button>
                    ) : null}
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
                    <span className="rounded-full bg-central-orange/10 px-2.5 py-1 text-[11px] font-medium text-central-orange">{filteredOrders.length}</span>
                  </div>
                </div>
                <div className="custom-scrollbar max-h-[68vh] space-y-0 overflow-y-auto pr-1">
                  {filteredOrders.length === 0 ? <div className="rounded-sm border border-dashed border-neutral-200 p-8 text-center text-sm text-neutral-500">{emptyOrdersMessage}</div> : filteredOrders.map((order) => {
                    const selectedDriverId = driverByOrder[order.id] ?? '';
                    const selectedDriver = activeDrivers.find((driver) => driver.id === selectedDriverId);
                    const commissionPercent = commissionByOrder[order.id] ?? selectedDriver?.commissionPercent ?? 0;
                    const isCustomCommission = Boolean(selectedDriver && selectedDriver.commissionPercent !== null && Math.abs(commissionPercent - selectedDriver.commissionPercent) >= 0.005);
                    const commissionAmount = order.deliveryCost * commissionPercent / 100;
                    const canAssign = dateKey(order.createdAt, businessTimeZone) === todayKey;

                    return (
                      <article key={order.id} className="border-b border-neutral-100 px-1 py-4 last:border-b-0 sm:px-2">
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
                          <Button size="sm" onClick={() => void handleAssign(order.id, selectedDriverId, commissionPercent)} disabled={busyId === order.id || !selectedDriver}>Asignar</Button>
                        </div>

                        {selectedDriver ? (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[11px] bg-[#f7f7f8] px-3 py-2 text-[11px]">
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

              <section className="min-w-0 rounded-[20px] border border-neutral-200/70 bg-white p-4 shadow-soft sm:p-5">
                <div className="mb-4"><h2 className="font-semibold text-central-carbon">Repartos en curso</h2><p className="text-xs text-neutral-500">Los estados logísticos se registran sin mezclar el historial comercial del pedido.</p></div>
                <div className="custom-scrollbar max-h-[68vh] space-y-0 overflow-y-auto pr-1">
                  {filteredAssignments.length === 0 ? <div className="rounded-sm border border-dashed border-neutral-200 p-8 text-center text-sm text-neutral-500">No hay repartos activos que coincidan con la búsqueda.</div> : filteredAssignments.map((item) => {
                    const canReassign = Boolean(item.orderCreatedAt && dateKey(item.orderCreatedAt, businessTimeZone) === todayKey);
                    return (
                    <article key={item.id} className="border-b border-neutral-100 px-1 py-4 last:border-b-0 sm:px-2">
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
                        <Button size="sm" variant="secondary" onClick={() => void handleAssign(item.orderId, driverByAssignment[item.id] ?? item.driverId, undefined, item.id)} disabled={busyId === item.id}><RotateCcw size={14} /> Reasignar</Button>
                        <Button size="sm" variant="danger" onClick={() => setPendingConfirmation({ type: 'cancel-assignment', assignment: item })} disabled={busyId === item.id}>Quitar</Button>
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
            <section className="rounded-[20px] border border-neutral-200/70 bg-white p-4 shadow-soft sm:p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-central-carbon">Equipo de reparto</h2><p className="text-xs text-neutral-500">La tarifa vigente se versiona; cada asignación referencia la tarifa histórica que le corresponde.</p></div><Button onClick={() => setDriverModal('new')}><UserPlus size={16} /> Alta</Button></div>
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {filteredDrivers.map((driver) => (
                  <article key={driver.id} className={`rounded-[15px] border p-4 transition-colors duration-200 ${driver.active ? 'border-neutral-200/70 bg-[#fafafa]' : 'border-neutral-200/70 bg-neutral-50 opacity-75'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><div className="flex items-center gap-2"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-central-orange/10 text-central-orange"><Bike size={17} /></span><div className="min-w-0"><p className="truncate font-semibold text-central-carbon">{driver.fullName}</p><p className="truncate text-xs text-neutral-500">{driver.email || 'Sin email'}</p></div></div></div>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${driver.active ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-200 text-neutral-600'}`}>{driver.active ? 'Activo' : 'Inactivo / pendiente'}</span>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-[12px] bg-white p-3 text-center"><div><p className="text-[11px] text-neutral-500">Comisión</p><p className="mt-1 text-sm font-semibold">{driver.commissionPercent ?? 0}%</p></div><div><p className="text-[11px] text-neutral-500">Activos</p><p className="mt-1 text-sm font-semibold">{driver.activeAssignments}</p></div><div><p className="text-[11px] text-neutral-500">Pendiente</p><p className="mt-1 text-sm font-semibold">{formatCurrency(driver.pendingCommission)}</p></div></div>
                    <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => setDriverModal(driver)}><Edit3 size={14} /> Editar</Button>{driver.active ? <Button size="sm" variant="secondary" onClick={() => { setResetDriver(driver); setNewPassword(''); }} disabled={busyId === driver.id}><ShieldCheck size={14} /> Clave</Button> : null}<Button size="sm" variant={driver.active ? 'danger' : 'dark'} onClick={() => setPendingConfirmation({ type: 'toggle-driver', driver })} disabled={busyId === driver.id}>{driver.active ? 'Desactivar' : 'Activar'}</Button></div>
                  </article>
                ))}
                {filteredDrivers.length === 0 ? <div className="md:col-span-2 2xl:col-span-3 rounded-sm border border-dashed border-neutral-200 p-10 text-center text-sm text-neutral-500">No hay repartidores que coincidan con la búsqueda.</div> : null}
              </div>
            </section>
          ) : null}

          {tab === 'settlements' ? (
            <div className="grid items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
              <section className="rounded-[20px] border border-neutral-200/70 bg-white p-4 shadow-soft sm:p-5">
                <div className="mb-5"><h2 className="font-semibold text-central-carbon">Nueva liquidación</h2><p className="text-xs text-neutral-500">Consolida únicamente entregas finalizadas todavía no incluidas en otra liquidación.</p></div>
                <div className="space-y-4">
                  <div><span className={labelClass}>Repartidor</span><SearchableSelect value={settlementDriver} options={allDriverOptions} onValueChange={setSettlementDriver} placeholder="Seleccionar repartidor" searchPlaceholder="Buscar repartidor…" className="!rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px] !shadow-none" /></div>
                  <div>
                    <span className={labelClass}>Desde</span>
                    <DatePickerField value={settlementFrom} onChange={setSettlementFrom} ariaLabel="Fecha desde de la liquidación" className="!rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px]" />
                  </div>
                  <div>
                    <span className={labelClass}>Hasta</span>
                    <DatePickerField value={settlementTo} onChange={setSettlementTo} ariaLabel="Fecha hasta de la liquidación" className="!rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-[12px]" />
                  </div>
                  <Button className="w-full" onClick={() => void handleCreateSettlement()} disabled={busyId === 'settlement-create'}><WalletCards size={16} /> Generar borrador</Button>
                </div>
                <div className="mt-5 rounded-sm border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-700"><strong>Saldo neto:</strong> comisión ganada menos efectivo cobrado. Un saldo negativo indica efectivo a rendir al negocio; uno positivo, importe a favor del repartidor.</div>
              </section>

              <section className="min-w-0 rounded-[20px] border border-neutral-200/70 bg-white p-4 shadow-soft sm:p-5">
                <div className="mb-4"><h2 className="font-semibold text-central-carbon">Historial de liquidaciones</h2><p className="text-xs text-neutral-500">Borradores, cierres pagados y conciliación de efectivo.</p></div>
                <div className="custom-scrollbar max-h-[70vh] space-y-3 overflow-y-auto pr-1">
                  {settlementsReady && !settlementsError ? data.settlements.map((item) => (
                    <article key={item.id} className="border-b border-neutral-100 px-1 py-4 last:border-b-0 sm:px-2">
                      <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-central-carbon">{item.driverName}</p><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : item.status === 'cancelled' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{item.status === 'paid' ? 'Pagada' : item.status === 'cancelled' ? 'Cancelada' : 'Borrador'}</span></div><p className="mt-1 text-xs text-neutral-500">{new Date(item.periodFrom).toLocaleDateString('es-AR', { timeZone: businessTimeZone })} — {new Date(new Date(item.periodTo).getTime() - 1).toLocaleDateString('es-AR', { timeZone: businessTimeZone })} · {item.deliveries} entregas</p></div><div className="text-right"><p className="font-semibold">{formatCurrency(item.commissionTotal)} comisión</p><p className="text-xs text-neutral-500">Efectivo {formatCurrency(item.cashCollected)}</p></div></div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[11px] bg-[#f7f7f8] px-3 py-2"><p className="text-sm font-semibold">Saldo neto: <span className={item.netBalance < 0 ? 'text-red-600' : 'text-emerald-700'}>{formatCurrency(item.netBalance)}</span></p>{item.status === 'draft' ? <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => setPendingConfirmation({ type: 'cancel-settlement', id: item.id })} disabled={busyId === item.id}>Cancelar</Button><Button size="sm" onClick={() => setPendingConfirmation({ type: 'pay-settlement', id: item.id })} disabled={busyId === item.id}><CheckCircle2 size={14} /> Confirmar pago</Button></div> : <span className="text-xs text-neutral-500">{item.paidAt ? `Cerrada ${formatDateTime(item.paidAt)}` : 'Sin movimiento pendiente'}</span>}</div>
                    </article>
                  )) : null}
                  {settlementsError ? <p role="alert" className="py-8 text-center text-sm text-red-600">{settlementsError}</p> : !settlementsReady ? <p role="status" className="py-8 text-center text-sm text-neutral-500">Cargando liquidaciones…</p> : null}
                  {settlementsReady && !settlementsError && data.settlements.length === 0 ? <div className="rounded-sm border border-dashed border-neutral-200 p-10 text-center text-sm text-neutral-500">Todavía no se generaron liquidaciones.</div> : null}
                </div>
              </section>
            </div>
          ) : null}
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
                <p role="status" className="py-4 text-[12px] text-neutral-500">Consultando entregas pendientes...</p>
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

      <Modal open={Boolean(resetDriver)} onClose={() => { setResetDriver(null); setNewPassword(''); }} title="Cambiar contraseña" size="sm" theme="light">
        <div>
          <p className="mb-4 text-sm leading-6 text-neutral-600">Definí una nueva contraseña para <strong>{resetDriver?.fullName}</strong>. El cambio se aplica inmediatamente al acceso del repartidor.</p>
          <label><span className={labelClass}>Nueva contraseña</span><PasswordInput variant="light" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoFocus autoComplete="new-password" /></label>
          <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => { setResetDriver(null); setNewPassword(''); }}>Cancelar</Button><Button onClick={() => void handleResetPassword()} disabled={!resetDriver || busyId === resetDriver.id}>Guardar contraseña</Button></div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingConfirmation)}
        title={confirmCopy.title}
        description={confirmCopy.description}
        confirmLabel={confirmCopy.label}
        tone={confirmCopy.tone}
        theme="light"
        isLoading={Boolean(pendingConfirmation && busyId)}
        onConfirm={executeConfirmation}
        onCancel={() => setPendingConfirmation(null)}
      />
    </div>
  );
}

import { getAccessManagementDashboard, resetAccessUserPassword, saveAccessUser, setAccessUserActive } from '@/features/access/services/access.service';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { requireSupabaseConfigured } from '@/lib/config/env';
import { createSharedRealtimeSubscription } from '@/lib/supabase/realtime-subscription';
import type { DeliveryAdminDashboard, DeliveryHistoryPage, DriverFormPayload, DeliveryCashPendingItem } from '../types/delivery-management.types';

import { DEFAULT_HISTORY_FILTERS, type DeliveryHistoryFilters } from '../types/delivery-history-filters.types';

type RpcError = { message: string } | null;
type RpcInvoker = <T>(name: string, args?: Record<string, unknown>) => Promise<{ data: T | null; error: RpcError }>;

function client() {
  requireSupabaseConfigured('gestionar delivery');
  return getSupabaseBrowserClient();
}

async function deliveryRpc<T>(name: string, args?: Record<string, unknown>) {
  const supabase = client();
  const invoke = supabase.rpc.bind(supabase) as unknown as RpcInvoker;
  const { data, error } = await invoke<T>(name, args);
  if (error) throw new Error(error.message);
  return data;
}

export async function getDeliveryAdminDashboard(includeSettlements = true): Promise<DeliveryAdminDashboard> {
  const delivery = await deliveryRpc<DeliveryAdminDashboard>('get_delivery_admin_dashboard_scoped', { include_settlements: includeSettlements });
  if (!delivery) throw new Error('El panel de delivery no devolvió información.');
  return delivery;
}


export async function getDeliveryCashPendingDetails(): Promise<DeliveryCashPendingItem[]> {
  const rows = await deliveryRpc<DeliveryCashPendingItem[]>('admin_delivery_cash_pending_details');
  return rows ?? [];
}

export async function getDeliveryHistoryPage({
  page = 1,
  pageSize = 10,
  filters = DEFAULT_HISTORY_FILTERS,
}: {
  page?: number;
  pageSize?: number;
  filters?: DeliveryHistoryFilters;
} = {}): Promise<DeliveryHistoryPage> {
  const safePage = Number.isFinite(page) ? Math.min(2147483647, Math.max(1, Math.trunc(page))) : 1;
  const safePageSize = Number.isFinite(pageSize) ? Math.max(1, Math.min(10, Math.trunc(pageSize))) : 10;
  const data = await deliveryRpc<DeliveryHistoryPage>('get_delivery_admin_history_filtered', {
    p_page: safePage,
    p_page_size: safePageSize,
    p_query: filters.query,
    p_status: filters.status,
    p_sort: filters.sort,
    p_direction: filters.direction,
  });
  if (!data) throw new Error('No se pudo obtener el historial de delivery.');
  return data;
}

export async function assignDelivery(
  orderId: string,
  driverId: string,
  commissionPercentOverride: number | null = null,
  note?: string,
) {
  const assignmentId = await deliveryRpc<string>('admin_assign_delivery', {
    order_uuid: orderId,
    driver_uuid: driverId,
    note: note?.trim() || null,
    commission_percent_override: commissionPercentOverride,
  });

  if (!assignmentId) return null;

  void client().functions.invoke('delivery-push', {
    body: {
      action: 'notifyAssignment',
      assignmentId,
    },
  }).then(({ error }) => {
    if (error) {
      console.warn('El pedido se asignó, pero no se pudo enviar la notificación push:', error.message);
    }
  }).catch((error) => {
    console.warn('El pedido se asignó, pero no se pudo enviar la notificación push:', error);
  });

  return assignmentId;
}

export async function cancelDeliveryAssignment(assignmentId: string, reason?: string) {
  await deliveryRpc<null>('admin_cancel_delivery_assignment', {
    assignment_uuid: assignmentId,
    reason: reason?.trim() || null,
  });
}

export async function createDeliverySettlement(driverId: string, from: string, to: string, notes?: string) {
  await deliveryRpc<string>('admin_create_delivery_settlement_for_dates', {
    driver_uuid: driverId,
    from_date: from,
    to_date: to,
    settlement_notes: notes?.trim() || null,
  });
}

export async function markDeliverySettlementPaid(settlementId: string) {
  await deliveryRpc<null>('admin_mark_delivery_settlement_paid', {
    settlement_uuid: settlementId,
  });
}

export async function cancelDeliverySettlement(settlementId: string) {
  await deliveryRpc<null>('admin_cancel_delivery_settlement', {
    settlement_uuid: settlementId,
  });
}

const subscribeDeliveryOrdersRealtime = createSharedRealtimeSubscription(
  'delivery-admin-operation',
  (channel, notifyListeners) =>
    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        notifyListeners,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'delivery_assignments' },
        notifyListeners,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'delivery_assignment_compensation' },
        notifyListeners,
      ),
);

export function subscribeToDeliveryOrders(onChange: () => void) {
  return subscribeDeliveryOrdersRealtime(onChange);
}

export async function saveDeliveryDriver(payload: DriverFormPayload) {
  const access = await getAccessManagementDashboard();
  const deliveryRole = access.roles.find((role) => role.code === 'delivery' && role.active);
  if (!deliveryRole) throw new Error('El rol Delivery no está disponible.');

  const existingUser = payload.driverId ? access.users.find((user) => user.id === payload.driverId) : undefined;
  const roleIds = existingUser
    ? [...new Set([...existingUser.roles.map((role) => role.id), deliveryRole.id])]
    : [deliveryRole.id];

  await saveAccessUser({
    userId: payload.driverId,
    fullName: payload.fullName,
    email: payload.email,
    phone: payload.phone,
    notes: existingUser?.notes ?? '',
    roleIds,
    vehicleType: payload.vehicleType,
    commissionPercent: payload.commissionPercent,
  });
}

export async function toggleDeliveryDriver(driverId: string, active: boolean) {
  await setAccessUserActive(driverId, active);
}

export async function resetDeliveryDriverPassword(driverId: string, password: string) {
  await resetAccessUserPassword(driverId, password);
}

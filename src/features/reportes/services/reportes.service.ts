import { requireSupabaseConfigured } from '@/lib/config/env';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type { Database } from '@/lib/supabase/database.types';
import type {
  ReportDataset,
  ReportFilters,
  ReportItem,
  ReportOrder,
  ReportOrdersPage,
  ReportSettledDeliveryCommission,
} from '../types/reporte.types';

const PAGE_SIZE = 1000;
const ITEM_ID_CHUNK_SIZE = 180;

type OrderRow = Database['public']['Tables']['orders']['Row'];
type OrderItemRow = Database['public']['Tables']['order_items']['Row'];
type DeliveryAssignmentRow = Database['public']['Tables']['delivery_assignments']['Row'];
type DeliverySettlementItemRow = Database['public']['Tables']['delivery_settlement_items']['Row'];
type DeliverySettlementRow = Database['public']['Tables']['delivery_settlements']['Row'];
type DeliveryCompensationRow = Database['public']['Tables']['delivery_assignment_compensation']['Row'];
type DeliveryRateRow = Database['public']['Tables']['delivery_driver_rates']['Row'];

function toStartIso(dateInput: string) {
  const [year, month, day] = dateInput.split('-').map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0).toISOString();
}

function toEndIso(dateInput: string) {
  const [year, month, day] = dateInput.split('-').map(Number);
  return new Date(year, month - 1, day, 23, 59, 59, 999).toISOString();
}

function mapOrder(row: OrderRow): ReportOrder {
  return {
    id: row.id,
    orderCode: row.order_code,
    customerId: row.customer_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email,
    deliveryMethod: row.delivery_method,
    address: row.address,
    customerLatitude: row.customer_latitude,
    customerLongitude: row.customer_longitude,
    deliveryDistanceKm: row.delivery_distance_km === null ? null : Number(row.delivery_distance_km),
    deliveryMapsUrl: row.delivery_maps_url,
    paymentMethod: row.payment_method,
    paymentPreference: row.payment_preference === 'combinado' ? 'combinado' : row.payment_method,
    subtotal: Number(row.subtotal),
    deliveryCost: Number(row.delivery_cost),
    total: Number(row.total),
    status: row.status,
    notes: row.notes,
    source: row.source,
    acceptedAt: row.accepted_at,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapItem(row: OrderItemRow): ReportItem {
  return {
    id: row.id,
    orderId: row.order_id,
    productId: row.product_id,
    categoryId: row.category_id,
    productName: row.product_name,
    categoryName: row.category_name?.trim() || null,
    categoryNameSource: row.category_name?.trim() ? 'sale_snapshot' : 'missing',
    imageUrl: row.image_url,
    isPromotion: row.is_promotion,
    discountCampaignId: row.discount_campaign_id,
    discountCampaignTitle: row.discount_campaign_title,
    discountPercent: row.discount_percent === null ? null : Number(row.discount_percent),
    originalUnitPrice: row.original_unit_price === null ? null : Number(row.original_unit_price),
    unitCostSnapshot: row.unit_cost_snapshot === null ? null : Number(row.unit_cost_snapshot),
    totalCostSnapshot: row.total_cost_snapshot === null ? null : Number(row.total_cost_snapshot),
    costSnapshotStatus: row.cost_snapshot_status,
    costSnapshotSource: row.cost_snapshot_source,
    quantity: row.quantity,
    unitPrice: Number(row.unit_price),
    total: Number(row.total),
    note: row.note,
    createdAt: row.created_at,
  };
}

function sanitizeSearch(search: string) {
  return search.trim().replace(/[,%()]/g, ' ').replace(/\s+/g, ' ');
}

async function fetchOrders(filters: ReportFilters): Promise<ReportOrder[]> {
  const supabase = getSupabaseBrowserClient();
  const rows: OrderRow[] = [];
  let offset = 0;

  while (true) {
    let query = supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (!filters.allTime) {
      query = query
        .gte('created_at', toStartIso(filters.from))
        .lte('created_at', toEndIso(filters.to));
    }

    if (filters.status === 'valid') query = query.neq('status', 'cancelado');
    if (filters.status === 'aceptado') query = query.eq('status', 'aceptado');
    if (filters.status === 'cancelado') query = query.eq('status', 'cancelado');
    if (filters.paymentMethod === 'combinado') query = query.eq('payment_preference', 'combinado');
    else if (filters.paymentMethod === 'efectivo') query = query.eq('payment_method','efectivo').or('payment_preference.is.null,payment_preference.neq.combinado');
    else if (filters.paymentMethod === 'transferencia') query = query.eq('payment_method','transferencia');
    else if (filters.paymentMethod === 'pedidosya') query = query.eq('payment_method','pedidosya');
    if (filters.deliveryMethod !== 'all') query = query.eq('delivery_method', filters.deliveryMethod);
    if (filters.source && filters.source !== 'all') query = query.eq('source', filters.source);

    const search = sanitizeSearch(filters.search);
    if (search) {
      query = query.or(`order_code.ilike.%${search}%,customer_name.ilike.%${search}%,customer_phone.ilike.%${search}%`);
    }

    const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);

    const page = (data ?? []) as OrderRow[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return rows.map(mapOrder);
}

async function fetchItems(orderIds: string[]): Promise<ReportItem[]> {
  if (!orderIds.length) return [];

  const supabase = getSupabaseBrowserClient();
  const rows: OrderItemRow[] = [];

  for (let index = 0; index < orderIds.length; index += ITEM_ID_CHUNK_SIZE) {
    const chunk = orderIds.slice(index, index + ITEM_ID_CHUNK_SIZE);
    let offset = 0;

    while (true) {
      const { data, error } = await supabase
        .from('order_items')
        .select('*')
        .in('order_id', chunk)
        .order('created_at', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error) throw new Error(error.message);

      const page = (data ?? []) as OrderItemRow[];
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }
  }

  return rows.map(mapItem);
}

/** Older order_items can keep category_id but lack category_name.
 * Never rewrite historical sales; annotate when the label comes from today's catalog.
 */
async function resolveMissingCategoryNames(items: ReportItem[]): Promise<ReportItem[]> {
  const missingIds = [...new Set(items
    .filter((item) => item.categoryNameSource === 'missing' && item.categoryId)
    .map((item) => item.categoryId as string))];
  if (!missingIds.length) return items;

  const client = getSupabaseBrowserClient();
  const categoryNames = new Map<string, string>();
  for (let index = 0; index < missingIds.length; index += ITEM_ID_CHUNK_SIZE) {
    const { data, error } = await client
      .from('categories')
      .select('id,name')
      .in('id', missingIds.slice(index, index + ITEM_ID_CHUNK_SIZE));
    if (error) throw new Error(`No se pudieron verificar las categorías del histórico: ${error.message}`);
    for (const category of data ?? []) {
      const name = String(category.name ?? '').trim();
      if (name) categoryNames.set(category.id, name);
    }
  }

  return items.map((item) => {
    if (item.categoryNameSource !== 'missing' || !item.categoryId) return item;
    const currentName = categoryNames.get(item.categoryId);
    return currentName
      ? { ...item, categoryName: currentName, categoryNameSource: 'current_catalog' as const }
      : item;
  });
}

async function fetchSettledDeliveryCommissions(
  orders: ReportOrder[],
): Promise<ReportSettledDeliveryCommission[]> {
  const deliveryOrders = orders.filter((order) => order.deliveryMethod === 'delivery');
  if (!deliveryOrders.length) return [];

  const supabase = getSupabaseBrowserClient();
  const orderMap = new Map(deliveryOrders.map((order) => [order.id, order]));
  const assignments: Pick<DeliveryAssignmentRow, 'id' | 'order_id' | 'rate_id'>[] = [];

  for (let index = 0; index < deliveryOrders.length; index += ITEM_ID_CHUNK_SIZE) {
    const orderIds = deliveryOrders.slice(index, index + ITEM_ID_CHUNK_SIZE).map((order) => order.id);
    const { data, error } = await supabase
      .from('delivery_assignments')
      .select('id,order_id,rate_id')
      .in('order_id', orderIds)
      .eq('status', 'delivered');

    if (error) throw new Error(error.message);
    assignments.push(...((data ?? []) as Pick<DeliveryAssignmentRow, 'id' | 'order_id' | 'rate_id'>[]));
  }

  if (!assignments.length) return [];

  const assignmentIds = assignments.map((assignment) => assignment.id);
  const settlementItems: Pick<DeliverySettlementItemRow, 'settlement_id' | 'assignment_id'>[] = [];

  for (let index = 0; index < assignmentIds.length; index += ITEM_ID_CHUNK_SIZE) {
    const { data, error } = await supabase
      .from('delivery_settlement_items')
      .select('settlement_id,assignment_id')
      .in('assignment_id', assignmentIds.slice(index, index + ITEM_ID_CHUNK_SIZE));

    if (error) throw new Error(error.message);
    settlementItems.push(...((data ?? []) as Pick<DeliverySettlementItemRow, 'settlement_id' | 'assignment_id'>[]));
  }

  if (!settlementItems.length) return [];

  const settlementIds = [...new Set(settlementItems.map((item) => item.settlement_id))];
  const settlements: Pick<DeliverySettlementRow, 'id' | 'paid_at'>[] = [];

  for (let index = 0; index < settlementIds.length; index += ITEM_ID_CHUNK_SIZE) {
    const { data, error } = await supabase
      .from('delivery_settlements')
      .select('id,paid_at')
      .in('id', settlementIds.slice(index, index + ITEM_ID_CHUNK_SIZE))
      .eq('status', 'paid');

    if (error) throw new Error(error.message);
    settlements.push(...((data ?? []) as Pick<DeliverySettlementRow, 'id' | 'paid_at'>[]));
  }

  if (!settlements.length) return [];

  const settlementMap = new Map(settlements.map((settlement) => [settlement.id, settlement]));
  const settlementItemByAssignment = new Map(
    settlementItems
      .filter((item) => settlementMap.has(item.settlement_id))
      .map((item) => [item.assignment_id, item]),
  );
  const paidAssignments = assignments.filter((assignment) => settlementItemByAssignment.has(assignment.id));
  if (!paidAssignments.length) return [];

  const paidAssignmentIds = paidAssignments.map((assignment) => assignment.id);
  const compensations: Pick<DeliveryCompensationRow, 'assignment_id' | 'delivery_fee_snapshot' | 'commission_percent_override'>[] = [];

  for (let index = 0; index < paidAssignmentIds.length; index += ITEM_ID_CHUNK_SIZE) {
    const { data, error } = await supabase
      .from('delivery_assignment_compensation')
      .select('assignment_id,delivery_fee_snapshot,commission_percent_override')
      .in('assignment_id', paidAssignmentIds.slice(index, index + ITEM_ID_CHUNK_SIZE));

    if (error) throw new Error(error.message);
    compensations.push(...((data ?? []) as Pick<DeliveryCompensationRow, 'assignment_id' | 'delivery_fee_snapshot' | 'commission_percent_override'>[]));
  }

  const rateIds = [...new Set(paidAssignments.map((assignment) => assignment.rate_id))];
  const rates: Pick<DeliveryRateRow, 'id' | 'commission_percent'>[] = [];

  for (let index = 0; index < rateIds.length; index += ITEM_ID_CHUNK_SIZE) {
    const { data, error } = await supabase
      .from('delivery_driver_rates')
      .select('id,commission_percent')
      .in('id', rateIds.slice(index, index + ITEM_ID_CHUNK_SIZE));

    if (error) throw new Error(error.message);
    rates.push(...((data ?? []) as Pick<DeliveryRateRow, 'id' | 'commission_percent'>[]));
  }

  const compensationMap = new Map(compensations.map((row) => [row.assignment_id, row]));
  const rateMap = new Map(rates.map((rate) => [rate.id, rate]));

  return paidAssignments.flatMap((assignment) => {
    const order = orderMap.get(assignment.order_id);
    const settlementItem = settlementItemByAssignment.get(assignment.id);
    const settlement = settlementItem ? settlementMap.get(settlementItem.settlement_id) : undefined;
    const compensation = compensationMap.get(assignment.id);
    const rate = rateMap.get(assignment.rate_id);
    if (!order || !settlementItem || !settlement || !rate) return [];

    const deliveryFee = Number(compensation?.delivery_fee_snapshot ?? order.deliveryCost);
    const commissionPercent = Number(compensation?.commission_percent_override ?? rate.commission_percent);
    const amount = Math.round((deliveryFee * commissionPercent / 100) * 100) / 100;

    return [{
      settlementId: settlementItem.settlement_id,
      assignmentId: assignment.id,
      orderId: assignment.order_id,
      commissionPercent,
      deliveryFee,
      amount,
      paidAt: settlement.paid_at,
    }];
  });
}

export async function getReportOrdersPage(
  filters: ReportFilters,
  page = 1,
  pageSize = 10,
): Promise<ReportOrdersPage> {
  requireSupabaseConfigured('consultar el detalle paginado de reportes');

  if (!filters.allTime && (!filters.from || !filters.to)) {
    throw new Error('Seleccioná un período válido para generar el reporte.');
  }

  if (!filters.allTime && filters.from > filters.to) {
    throw new Error('La fecha desde no puede ser posterior a la fecha hasta.');
  }

  const safePageSize = Math.max(1, Math.min(10, Math.trunc(pageSize)));
  const safePage = Math.max(1, Math.trunc(page));
  const from = (safePage - 1) * safePageSize;
  const to = from + safePageSize - 1;
  const supabase = getSupabaseBrowserClient();

  let query = supabase
    .from('orders')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (!filters.allTime) {
    query = query
      .gte('created_at', toStartIso(filters.from))
      .lte('created_at', toEndIso(filters.to));
  }

  if (filters.status === 'valid') query = query.neq('status', 'cancelado');
  if (filters.status === 'aceptado') query = query.eq('status', 'aceptado');
  if (filters.status === 'cancelado') query = query.eq('status', 'cancelado');
  if (filters.paymentMethod === 'combinado') query = query.eq('payment_preference', 'combinado');
    else if (filters.paymentMethod === 'efectivo') query = query.eq('payment_method','efectivo').or('payment_preference.is.null,payment_preference.neq.combinado');
    else if (filters.paymentMethod === 'transferencia') query = query.eq('payment_method','transferencia');
    else if (filters.paymentMethod === 'pedidosya') query = query.eq('payment_method','pedidosya');
  if (filters.deliveryMethod !== 'all') query = query.eq('delivery_method', filters.deliveryMethod);
  if (filters.source && filters.source !== 'all') query = query.eq('source', filters.source);

  const search = sanitizeSearch(filters.search);
  if (search) {
    query = query.or(`order_code.ilike.%${search}%,customer_name.ilike.%${search}%,customer_phone.ilike.%${search}%`);
  }

  const { data, error, count } = await query.range(from, to);
  if (error) throw new Error(error.message);

  return {
    orders: ((data ?? []) as OrderRow[]).map(mapOrder),
    total: count ?? 0,
    page: safePage,
    pageSize: safePageSize,
  };
}

export async function getReportData(filters: ReportFilters): Promise<ReportDataset> {
  requireSupabaseConfigured('generar reportes');

  if (!filters.allTime && (!filters.from || !filters.to)) {
    throw new Error('Seleccioná un período válido para generar el reporte.');
  }

  if (!filters.allTime && filters.from > filters.to) {
    throw new Error('La fecha desde no puede ser posterior a la fecha hasta.');
  }

  const orders = await fetchOrders(filters);
  const [items, settledDeliveryCommissions] = await Promise.all([
    fetchItems(orders.map((order) => order.id)),
    fetchSettledDeliveryCommissions(orders),
  ]);

  return { orders, items: await resolveMissingCategoryNames(items), settledDeliveryCommissions };
}

export async function getCompleteReportData(): Promise<ReportDataset> {
  return getReportData({
    from: '',
    to: '',
    allTime: true,
    status: 'all',
    paymentMethod: 'all',
    deliveryMethod: 'all',
    search: '',
  });
}

/** Collection dates are independent of order creation dates. No presumed legacy receipts. */
export async function getConfirmedPaymentCollections(
  filters: ReportFilters,
): Promise<{cash:number;transfer:number;total:number;payments:number;refunds:number;reversals:number}> {
  requireSupabaseConfigured('consultar cobros registrados');
  const from = filters.allTime ? null : toStartIso(filters.from);
  const to = filters.allTime ? null : new Date(new Date(toEndIso(filters.to)).getTime()+1).toISOString();
  const { data, error } = await getSupabaseBrowserClient().rpc('admin_payment_collections_summary', {
    from_ts: from, to_ts: to,
  });
  if (error) throw new Error(error.message);
  const result = data && typeof data === 'object' && !Array.isArray(data)
    ? data as Record<string, unknown> : {};
  return {
    cash: Number(result.cash ?? 0),
    transfer: Number(result.transfer ?? 0),
    total: Number(result.total ?? 0),
    payments: Number(result.payments ?? 0),
    refunds: Number(result.refunds ?? 0),
    reversals: Number(result.reversals ?? 0),
  };
}

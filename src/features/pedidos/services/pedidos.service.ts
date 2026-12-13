import type { Order, OrderFilters, OrderStatus, OrderListFilters, OrderListPage } from '../types/pedido.types';
import { getSupabaseBrowserClient as getCustomerSupabase } from '@/lib/supabase/client';
import { mapHistoryRow, mapOrderItemRow, mapOrderRow } from '../mappers/pedido.mapper';
import { isSupabaseConfigured, requireSupabaseConfigured } from '@/lib/config/env';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { createSharedRealtimeSubscription } from '@/lib/supabase/realtime-subscription';
import type { Database, Json } from '@/lib/supabase/database.types';

type OrderRow = Database['public']['Tables']['orders']['Row'];
type OrderItemRow = Database['public']['Tables']['order_items']['Row'];
type HistoryRow = Database['public']['Tables']['order_status_history']['Row'];

async function hydrateOrders(rows: OrderRow[]): Promise<Order[]> {
  if (!rows.length) return [];

  const ids = rows.map((row) => row.id);
  const supabase = getSupabaseBrowserClient();
  const [
    { data: itemData, error: itemError },
    { data: historyData, error: historyError },
  ] = await Promise.all([
    supabase.from('order_items').select('*').in('order_id', ids).order('created_at'),
    supabase.from('order_status_history').select('*').in('order_id', ids).order('created_at'),
  ]);

  if (itemError) throw new Error(itemError.message);
  if (historyError) throw new Error(historyError.message);

  const itemsByOrder = new Map<string, ReturnType<typeof mapOrderItemRow>[]>();
  for (const row of (itemData ?? []) as OrderItemRow[]) {
    itemsByOrder.set(row.order_id, [
      ...(itemsByOrder.get(row.order_id) ?? []),
      mapOrderItemRow(row),
    ]);
  }

  const historyByOrder = new Map<string, ReturnType<typeof mapHistoryRow>[]>();
  for (const row of (historyData ?? []) as HistoryRow[]) {
    historyByOrder.set(row.order_id, [
      ...(historyByOrder.get(row.order_id) ?? []),
      mapHistoryRow(row),
    ]);
  }

  return rows.map((row) => mapOrderRow(
    row,
    itemsByOrder.get(row.id) ?? [],
    historyByOrder.get(row.id) ?? [],
  ));
}

export async function getPedidos(filters: OrderFilters = {}): Promise<Order[]> {
  requireSupabaseConfigured('consultar los pedidos');

  let query = getSupabaseBrowserClient()
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }

  if (filters.search?.trim()) {
    const search = filters.search.trim();
    query = query.or(
      `order_code.ilike.%${search}%,customer_name.ilike.%${search}%,customer_phone.ilike.%${search}%`,
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return hydrateOrders((data ?? []) as OrderRow[]);
}

export async function getPedidosPage(filters:OrderListFilters={}):Promise<OrderListPage>{
 requireSupabaseConfigured('consultar los pedidos');
 const {data,error}=await getSupabaseBrowserClient().rpc('admin_orders_page',{p_search:filters.search?.trim()??'',p_status:filters.status??'all',p_delivery:filters.delivery??'all',p_sort:filters.sort??'date',p_desc:filters.descending??true,p_page:filters.page??1});
 if(error)throw new Error(error.message);
 const result=data as unknown as {rows:{order:OrderRow;items:OrderItemRow[]}[];total:number;accepted:number;cancelled:number;page:number};
 if(!result||!Array.isArray(result.rows))throw new Error('No se pudo recuperar el listado de pedidos.');
 return {...result,rows:result.rows.map(row=>mapOrderRow(row.order,row.items.map(mapOrderItemRow)))};
}
export async function getPedidoByCode(code: string): Promise<Order | null> {
  requireSupabaseConfigured('buscar un pedido');

  const { data, error } = await getSupabaseBrowserClient()
    .from('orders')
    .select('*')
    .ilike('order_code', code)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return (await hydrateOrders([data as OrderRow]))[0] ?? null;
}

export async function createPublicPedido(payload: Json): Promise<Order & {claimToken?:string}> {
  const {data:{session}}=await getCustomerSupabase().auth.getSession();
  const response = await fetch('/api/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(session?.access_token ? {Authorization:`Bearer ${session.access_token}`} : {}),
    },
    cache: 'no-store',
    body: JSON.stringify({ payload }),
  });

  const result = await response.json() as { order?: Order; claimToken?:string|null;error?: string };

  if (!response.ok || !result.order) {
    throw new Error(result.error || 'No se pudo confirmar el pedido.');
  }

  return {...result.order,claimToken:result.claimToken??undefined};
}

export async function updatePedidoStatus(id: string, status: OrderStatus): Promise<Order> {
  requireSupabaseConfigured('actualizar el estado del pedido');

  const { data, error } = await getSupabaseBrowserClient()
    .from('orders')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  const updated = (await hydrateOrders([data as OrderRow]))[0];
  if (!updated) throw new Error('No se pudo recuperar el pedido actualizado.');
  return updated;
}

export type OrderEditItemInput =
  | { itemId: string; quantity: number; note: string }
  | { productId: string; quantity: number; note: string };

export interface OrderEditResult {
  orderId: string;
  oldTotal: number;
  newTotal: number;
  difference: number;
}

/** Edición atómica de los renglones: los precios siempre los determina la base. */
export async function editPedidoItems(
  id: string,
  expectedUpdatedAt: string,
  items: OrderEditItemInput[],
): Promise<OrderEditResult> {
  requireSupabaseConfigured('editar un pedido');
  const { data, error } = await getSupabaseBrowserClient()
    .rpc('admin_edit_order_items', {
      target_order_id: id,
      expected_updated_at: expectedUpdatedAt,
      requested_items: items as unknown as Json,
    });

  if (error) throw new Error(error.message);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('No recibimos la confirmación del pedido actualizado.');
  }
  const response = data as Record<string, Json | undefined>;
  return {
    orderId: String(response.orderId),
    oldTotal: Number(response.oldTotal),
    newTotal: Number(response.newTotal),
    difference: Number(response.difference),
  };
}

export async function cancelPedido(id:string,expectedUpdatedAt?:string){
 requireSupabaseConfigured('cancelar el pedido');
 let query=getSupabaseBrowserClient().from('orders').update({status:'cancelado'}).eq('id',id).neq('status','cancelado');
 if(expectedUpdatedAt)query=query.eq('updated_at',expectedUpdatedAt);
 const {data,error}=await query.select('id').maybeSingle();
 if(error)throw new Error(error.message);
 if(!data)throw new Error('El pedido cambió o ya fue cancelado. Actualizá el listado antes de continuar.');
}

const subscribeOrdersRealtime = createSharedRealtimeSubscription(
  'admin-orders',
  (channel, notifyListeners) =>
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      notifyListeners,
    ),
);

export function subscribeToOrders(onChange: () => void) {
  if (!isSupabaseConfigured()) return () => undefined;
  return subscribeOrdersRealtime(onChange);
}

export async function getSeenOrderIds(): Promise<string[]> {
  requireSupabaseConfigured('consultar las notificaciones de pedidos');

  const supabase = getSupabaseBrowserClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw new Error(userError.message);
  if (!userData.user) return [];

  const { data, error } = await supabase
    .from('order_notification_reads')
    .select('order_id')
    .eq('admin_id', userData.user.id);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => row.order_id);
}

export async function markOrdersAsSeen(orderIds: string[]) {
  requireSupabaseConfigured('guardar las notificaciones vistas');
  if (!orderIds.length) return;

  const supabase = getSupabaseBrowserClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw new Error(userError.message);
  if (!userData.user) return;

  const { error } = await supabase
    .from('order_notification_reads')
    .upsert(
      orderIds.map((orderId) => ({
        admin_id: userData.user!.id,
        order_id: orderId,
      })),
      { onConflict: 'admin_id,order_id' },
    );

  if (error) throw new Error(error.message);
}

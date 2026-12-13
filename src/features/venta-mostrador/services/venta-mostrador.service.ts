import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { requireSupabaseConfigured } from '@/lib/config/env';
import type { Database, Json, OrderStatus } from '@/lib/supabase/database.types';

export type CounterServiceMode = 'takeaway' | 'dine_in';
export type CounterPaymentMethod = 'efectivo' | 'transferencia' | 'combinado' | 'pedidosya';
export type SalesChannel = 'counter' | 'pedidosya';

type OrderRow = Database['public']['Tables']['orders']['Row'];

export interface CounterSaleItemInput {
  productId: string;
  quantity: number;
}

export interface CreateCounterSaleInput {
  customerName?: string;
  customerPhone?: string;
  serviceMode: CounterServiceMode;
  paymentMethod: CounterPaymentMethod;
  transferAmount?: number;
  requestKey?: string;
  expectedUpdatedAt?: string;
  expectedTotal?: number;
  notes?: string;
  items: CounterSaleItemInput[];
}

export interface CounterSaleResult {
  orderId: string;
  orderCode: string;
  total: number;
}

export interface CounterSaleListItem {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  serviceMode: CounterServiceMode;
  paymentMethod: CounterPaymentMethod;
  subtotal: number;
  total: number;
  status: OrderStatus;
  notes: string;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CounterSaleEditItem {
  id: string;
  productId: string | null;
  categoryId: string | null;
  productName: string;
  imageUrl: string | null;
  isPromotion: boolean;
  quantity: number;
  unitPrice: number;
  createdAt: string;
}

export interface CounterSaleEditData extends CounterSaleListItem {
  items: CounterSaleEditItem[];
}

export interface CounterSalesPage {
  rows: CounterSaleListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export type CounterSortKey='date'|'code'|'customer'|'payment'|'units'|'total'|'status';
export type CounterSaleFilters={search?:string;status?:'all'|'entregado'|'cancelado';payment?:'all'|'efectivo'|'transferencia'|'combinado';mode?:'all'|CounterServiceMode;sort?:CounterSortKey;descending?:boolean};

const COUNTER_NOTE_PREFIX = 'Venta mostrador ·';

async function savePedidosYaSale(input: CreateCounterSaleInput, orderId?: string): Promise<CounterSaleResult> {
  if (!input.requestKey) throw new Error('Falta identificar la operación.');
  const {data,error}=await getSupabaseBrowserClient().rpc('admin_save_pedidosya_sale',{payload:{
    requestKey:input.requestKey,orderId:orderId??null,expectedUpdatedAt:input.expectedUpdatedAt??null,
    customerName:input.customerName??'',notes:input.notes??'',
    items:input.items.map(item=>({productId:item.productId,quantity:item.quantity})),
  } as Json});
  if(error) throw new Error(error.message);
  if(!data || typeof data!=='object' || Array.isArray(data) || !data.orderId || !data.orderCode || !Number.isFinite(Number(data.total))) throw new Error('No se pudo confirmar la venta.');
  return {orderId:String(data.orderId),orderCode:String(data.orderCode),total:Number(data.total)};
}

function parseCounterNotes(value: string | null) {
  const lines = (value ?? '').split('\n');
  const header = lines.shift() ?? '';
  const serviceMode: CounterServiceMode = header.includes('Comer en el local') ? 'dine_in' : 'takeaway';

  return {
    serviceMode,
    notes: lines.join('\n').trim(),
  };
}

function mapCounterSale(
  row: Pick<OrderRow, 'id' | 'order_code' | 'customer_name' | 'customer_phone' | 'payment_method' | 'payment_preference' | 'subtotal' | 'total' | 'status' | 'notes' | 'created_at' | 'updated_at'>,
  itemCount: number,
): CounterSaleListItem {
  const parsed = row.payment_method === 'pedidosya' ? {serviceMode:'takeaway' as const,notes:row.notes??''} : parseCounterNotes(row.notes);
  return {
    id: row.id,
    orderCode: row.order_code,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    serviceMode: parsed.serviceMode,
    paymentMethod: row.payment_preference === 'combinado' ? 'combinado' : row.payment_method,
    subtotal: Number(row.subtotal),
    total: Number(row.total),
    status: row.status,
    notes: parsed.notes,
    itemCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function saveCounterSale(input:CreateCounterSaleInput,orderId?:string):Promise<CounterSaleResult>{
 requireSupabaseConfigured('guardar una venta de mostrador');
 if(input.paymentMethod==='pedidosya')return savePedidosYaSale(input,orderId);
 if(input.paymentMethod==='combinado'&&process.env.NEXT_PUBLIC_ENABLE_MIXED_PAYMENTS!=='true')throw new Error('El pago combinado no está habilitado.');
 if(!input.requestKey||typeof input.expectedTotal!=='number'||!Number.isFinite(input.expectedTotal))throw new Error('Falta confirmar el total de la venta.');
 const {data,error}=await getSupabaseBrowserClient().rpc('admin_save_counter_sale',{payload:{
  requestKey:input.requestKey,orderId:orderId??null,expectedUpdatedAt:input.expectedUpdatedAt??null,expectedTotal:input.expectedTotal,
  customerName:input.customerName??'',customerPhone:input.customerPhone??'',serviceMode:input.serviceMode,paymentMethod:input.paymentMethod,
  ...(input.paymentMethod==='combinado'?{transferAmount:input.transferAmount}:{}),notes:input.notes??'',items:input.items.map(item=>({productId:item.productId,quantity:item.quantity}))
 } as Json});
 if(error)throw new Error(error.message);
 if(!data||typeof data!=='object'||Array.isArray(data)||!data.orderId||!data.orderCode||!Number.isFinite(Number(data.total)))throw new Error('No se pudo confirmar la venta.');
 return {orderId:String(data.orderId),orderCode:String(data.orderCode),total:Number(data.total)};
}
export async function createCounterSale(input:CreateCounterSaleInput){return saveCounterSale(input);}
export async function getCounterSales({
  page = 1,
  pageSize = 10,
  channel = 'counter',filters={},
}: {
  page?: number;
  pageSize?: number;
  channel?: SalesChannel;
  filters?:CounterSaleFilters;
} = {}): Promise<CounterSalesPage> {
  requireSupabaseConfigured('consultar ventas de mostrador');

  const safePageSize = Math.max(1, Math.min(10, Math.trunc(pageSize)));
  const safePage = Math.max(1, Math.trunc(page));
  const from = (safePage - 1) * safePageSize;
  const to = from + safePageSize - 1;
  const supabase = getSupabaseBrowserClient();

  if(channel==='counter'){
    const {data,error}=await supabase.rpc('admin_counter_sales_page',{p_search:filters.search?.trim()??'',p_status:filters.status??'all',p_payment:filters.payment??'all',p_mode:filters.mode??'all',p_sort:filters.sort??'date',p_desc:filters.descending??true,p_page:safePage});
    if(error)throw new Error(error.message);
    const result=data as unknown as {rows:(OrderRow&{units:number})[];total:number;page:number};
    if(!result||!Array.isArray(result.rows))throw new Error('No se pudo recuperar el historial de ventas.');
    return {rows:result.rows.map(row=>mapCounterSale(row,Number(row.units))),total:result.total,page:result.page,pageSize:10};
  }
  const query = supabase
    .from('orders')
    .select('id,order_code,customer_name,customer_phone,payment_method,payment_preference,subtotal,total,status,notes,created_at,updated_at', { count: 'exact' })
    .eq('source','pedidosya');
  const {data,error,count}=await query.order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const itemCounts = new Map<string, number>();

  if (rows.length) {
    const { data: items, error: itemsError } = await supabase
      .from('order_items')
      .select('order_id,quantity')
      .in('order_id', rows.map((row) => row.id));

    if (itemsError) throw new Error(itemsError.message);

    for (const item of items ?? []) {
      itemCounts.set(item.order_id, (itemCounts.get(item.order_id) ?? 0) + Number(item.quantity));
    }
  }

  return {
    rows: rows.map((row) => mapCounterSale(row, itemCounts.get(row.id) ?? 0)),
    total: count ?? 0,
    page: safePage,
    pageSize: safePageSize,
  };
}

export async function getCounterSaleForEdit(orderId: string, channel: SalesChannel = 'counter'): Promise<CounterSaleEditData> {
  requireSupabaseConfigured('editar una venta de mostrador');

  const supabase = getSupabaseBrowserClient();
  let query = supabase
    .from('orders')
    .select('id,order_code,customer_name,customer_phone,payment_method,payment_preference,subtotal,total,status,notes,created_at,updated_at')
    .eq('id', orderId)
    .eq('source',channel==='pedidosya'?'pedidosya':'admin');
  if(channel==='counter') query=query.like('notes', `${COUNTER_NOTE_PREFIX}%`);
  const {data:order,error:orderError}=await query.single();

  if (orderError) throw new Error(orderError.message);
  if (order.status === 'cancelado') throw new Error('Las ventas canceladas no pueden editarse.');
  if (order.payment_preference === 'combinado') throw new Error('La venta mixta ya tiene cobros registrados y no puede editarse.');

  const { data: items, error: itemsError } = await supabase
    .from('order_items')
    .select('id,product_id,category_id,product_name,image_url,is_promotion,quantity,unit_price,created_at')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true });

  if (itemsError) throw new Error(itemsError.message);

  const sale = mapCounterSale(
    order,
    (items ?? []).reduce((total, item) => total + Number(item.quantity), 0),
  );

  return {
    ...sale,
    items: (items ?? []).map((item) => ({
      id: item.id,
      productId: item.product_id,
      categoryId: item.category_id,
      productName: item.product_name,
      imageUrl: item.image_url,
      isPromotion: item.is_promotion,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
      createdAt: item.created_at,
    })),
  };
}

export async function updateCounterSale(orderId:string,input:CreateCounterSaleInput){return saveCounterSale(input,orderId);}

export async function cancelCounterSale(orderId: string, channel: SalesChannel = 'counter',expectedUpdatedAt?:string) {
  requireSupabaseConfigured('cancelar una venta de mostrador');

  const supabase = getSupabaseBrowserClient();
  let query = supabase
    .from('orders')
    .update({ status: 'cancelado' })
    .eq('id', orderId)
    .eq('source',channel==='pedidosya'?'pedidosya':'admin');
  if(channel==='counter') query=query.like('notes', `${COUNTER_NOTE_PREFIX}%`);
  if(expectedUpdatedAt)query=query.eq('updated_at',expectedUpdatedAt);
  const {data,error}=await query.neq('status', 'cancelado')
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('La venta cambió, no existe o ya fue cancelada. Actualizá el historial.');
}

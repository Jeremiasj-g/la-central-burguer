import type { DeliveryMethod, PaymentMethodType } from '@/features/checkout/types/checkout.types';

export type OrderStatus = 'pendiente' | 'aceptado' | 'en_preparacion' | 'listo' | 'en_camino' | 'entregado' | 'cancelado';

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  note?: string;
}

export interface OrderTimelineEntry {
  status: OrderStatus;
  date: string;
  description: string;
}

export interface Order {
  id: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryMethod: DeliveryMethod;
  address?: string;
  customerLat?: number;
  customerLng?: number;
  deliveryDistanceKm?: number;
  deliveryRouteDistanceKm?: number;
  deliveryStraightDistanceKm?: number;
  deliveryRouteDurationSeconds?: number;
  deliveryRouteProvider?: string;
  deliveryTravelMode?: string;
  deliveryRouteVia?: string;
  deliveryRouteQuotedAt?: string;
  deliveryMapsUrl?: string;
  paymentMethod: Exclude<PaymentMethodType, 'combinado'> | 'pedidosya';
  paymentPreference?: PaymentMethodType | 'pedidosya';
  paymentPlan?: { transfer: number; cash: number };
  items: OrderItem[];
  subtotal: number;
  deliveryCost: number;
  total: number;
  status: OrderStatus;
  notes?: string;
  timeline: OrderTimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryMethod: DeliveryMethod;
  address?: string;
  customerLat?: number;
  customerLng?: number;
  deliveryDistanceKm?: number;
  deliveryMapsUrl?: string;
  paymentMethod: PaymentMethodType;
  notes?: string;
}

export interface OrderFilters {
  search?: string;
  status?: 'all' | OrderStatus;
}

export type OrderSortKey='code'|'customer'|'status'|'date'|'total';
export type OrderListFilters=OrderFilters & {delivery?:'all'|'delivery'|'retiro_local';sort?:OrderSortKey;descending?:boolean;page?:number};
export interface OrderListPage {rows:Order[];total:number;accepted:number;cancelled:number;page:number}

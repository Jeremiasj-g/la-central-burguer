'use client';

import { CalendarDays, ExternalLink, MapPin, Pencil, Truck, Wallet, UserRound, XCircle } from 'lucide-react';
import { businessDate } from '@/features/promociones/utils/descuentos.utils';
import { ReportSortableHeader } from '@/features/reportes/components/ReportSortableHeader';
import { Select } from '@/shared/components/ui/Select';
import type { Order,OrderSortKey } from '../types/pedido.types';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';

type PedidosTableProps = {
  orders: Order[];
  sort:{key:OrderSortKey;descending:boolean};
  onSort:(key:string)=>void;
  onCancelOrder: (id: string) => void;
  onEditOrder: (order: Order) => void;
  onPaymentOrder: (order: Order) => void;
  businessTimeZone?: string;
};

function MixedPaymentLabel(){
  return <span className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800"><Wallet size={13} strokeWidth={1.8} aria-hidden="true"/>Pago mixto</span>;
}

function OrderStatus({ order }: { order: Order }) {
  const cancelled = order.status === 'cancelado';
  const complete=order.status==='entregado';
  const neutral=!cancelled&&!complete&&order.status!=='aceptado';
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${cancelled ? 'bg-red-50 text-red-700 ring-red-200/75' : neutral?'bg-amber-50 text-amber-800 ring-amber-200/75':'bg-emerald-50 text-emerald-700 ring-emerald-200/75'}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cancelled ? 'bg-red-500' : neutral?'bg-amber-500':'bg-emerald-500'}`} />
      <span className="truncate capitalize">{order.status.replaceAll('_', ' ')}</span>
    </span>
  );
}

function CancelOrderButton({ order, onCancelOrder, compact = false }: {
  order: Order;
  onCancelOrder: (id: string) => void;
  compact?: boolean;
}) {
  if (order.status === 'cancelado') {
    return <span className="text-[11px] font-normal text-neutral-400">Sin acciones</span>;
  }

  return (
    <button
      type="button"
      aria-label={`Cancelar pedido ${order.orderCode}`}
      title="Marcar este pedido como cancelado"
      onClick={() => onCancelOrder(order.id)}
      className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-red-200/80 bg-red-50 px-3 text-[11px] font-medium text-red-600 outline-none transition-[background-color,border-color,transform] duration-200 motion-reduce:transition-none hover:border-red-300 hover:bg-red-100 focus-visible:ring-2 focus-visible:ring-red-300/40 active:scale-[.97] ${compact ? 'w-9 px-0' : ''}`}
    >
      <XCircle size={15} strokeWidth={1.8} />
      {!compact ? 'Cancelar' : null}
    </button>
  );
}

function isEditableToday(order: Order, timezone?: string) {
  return ['pendiente', 'aceptado', 'en_preparacion'].includes(order.status)
    && businessDate(new Date(order.createdAt), timezone) === businessDate(new Date(), timezone);
}

function EditOrderButton({ order, onEditOrder, compact = false }: {
  order: Order;
  onEditOrder: (order: Order) => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      title="Agregar o modificar productos del pedido"
      aria-label={`Editar productos del pedido ${order.orderCode}`}
      onClick={() => onEditOrder(order)}
      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] bg-[#191b20] px-3 text-[11px] font-medium text-white transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-central-orange ${compact ? 'px-2.5' : ''}`}
    >
      <Pencil size={14} strokeWidth={1.8} />
      Editar
    </button>
  );
}

function PaymentOrderButton({ order, onPaymentOrder }: { order: Order; onPaymentOrder: (order: Order) => void; }) {
  if(order.paymentMethod==='pedidosya')return <span className="text-[11px] font-medium text-[#EA044E]">PedidosYa</span>;
  if (process.env.NEXT_PUBLIC_ENABLE_MIXED_PAYMENTS !== 'true') return null;
  return <button type="button" onClick={() => onPaymentOrder(order)}
    title="Consultar o registrar cobros de este pedido"
    aria-label={`Gestionar cobro del pedido ${order.orderCode}`}
    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] border border-neutral-200 bg-white px-3 text-[11px] font-medium text-neutral-800 transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-central-orange">
    <Wallet size={14} strokeWidth={1.8} /> Cobro
  </button>;
}

function OrderCard({ order, onCancelOrder, onEditOrder, onPaymentOrder, businessTimeZone }: {
  order: Order;
  onCancelOrder: (id: string) => void;
  onEditOrder: (order: Order) => void;
  onPaymentOrder: (order: Order) => void;
  businessTimeZone?: string;
}) {
  const products = order.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ');
  const delivery = order.deliveryMethod === 'delivery';

  return (
    <article className={`flex min-w-0 flex-col overflow-hidden rounded-[18px] border p-4 transition-colors duration-200 motion-reduce:transition-none ${order.paymentPreference==='combinado'?'border-amber-200/70 bg-[#fffbf4] hover:border-amber-300/70':'border-neutral-200/75 bg-white hover:border-neutral-300'}`}>
      <div className="flex min-w-0 items-start justify-between gap-3 border-b border-neutral-100 pb-3">
        <div className="min-w-0">
          <p className="truncate font-mono text-[12px] font-semibold tracking-[-.025em] text-central-ember" title={order.orderCode}>
            {order.orderCode}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-neutral-400">
            <CalendarDays size={13} strokeWidth={1.8} />
            {formatDateTime(order.createdAt)}
          </p>
          {order.paymentPreference==='combinado'&&<MixedPaymentLabel/>}
        </div>
        <OrderStatus order={order} />
      </div>

      <div className="mt-3 min-w-0">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[#f5f5f7] text-neutral-500">
            <UserRound size={15} strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-neutral-900" title={order.customerName}>{order.customerName}</p>
            <p className="truncate text-[11px] text-neutral-500" title={order.customerPhone}>{order.customerPhone}</p>
          </div>
        </div>
        <p className="mt-3 line-clamp-2 break-words text-[12px] leading-5 text-neutral-600" title={products}>
          {products}
        </p>
      </div>

      <div className="mt-4 min-w-0 border-t border-neutral-100 py-2.5">
        <p className="flex items-center gap-2 text-[11px] font-medium text-neutral-700">
          {delivery ? <Truck size={14} strokeWidth={1.8} className="shrink-0 text-neutral-500" /> : <MapPin size={14} strokeWidth={1.8} className="shrink-0 text-neutral-500" />}
          {delivery ? 'Delivery' : 'Retiro en local'}
        </p>
        {delivery && order.address ? (
          <p className="mt-1 line-clamp-2 break-words text-[11px] leading-[18px] text-neutral-500" title={order.address}>{order.address}</p>
        ) : null}
        {typeof order.deliveryDistanceKm === 'number' ? (
          <p className="mt-1 text-[11px] text-neutral-500">Distancia aprox.: {order.deliveryDistanceKm.toFixed(1)} km</p>
        ) : null}
        {order.deliveryMapsUrl ? (
          <a href={order.deliveryMapsUrl} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-central-ember transition-colors duration-200 motion-reduce:transition-none hover:text-central-orange">
            Ver ubicación <ExternalLink size={12} strokeWidth={1.8} />
          </a>
        ) : null}
      </div>

      <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
        <div className="min-w-0">
          <p className="text-[10px] text-neutral-400">Total del pedido</p>
          <p className="mt-0.5 break-words text-[19px] font-semibold leading-tight tracking-[-.04em] tabular-nums text-neutral-950">
            {formatCurrency(order.total)}
          </p>
          {delivery ? (
            <p className="mt-1 text-[10px] text-neutral-500">
              Envío: {order.deliveryCost > 0 ? formatCurrency(order.deliveryCost) : 'A confirmar'}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <PaymentOrderButton order={order} onPaymentOrder={onPaymentOrder} />
          {isEditableToday(order, businessTimeZone) ? <EditOrderButton order={order} onEditOrder={onEditOrder} /> : null}
          <CancelOrderButton order={order} onCancelOrder={onCancelOrder} compact />
        </div>
      </div>
    </article>
  );
}

export function PedidosTable({ orders,sort,onSort,onCancelOrder, onEditOrder, onPaymentOrder, businessTimeZone }: PedidosTableProps) {
  return (
    <section aria-label="Resultados de pedidos" className="min-w-0">
      <div className="mb-3 flex items-center gap-2 xl:hidden"><div className="flex-1"><Select variant="light" aria-label="Ordenar pedidos" value={sort.key} options={[{value:'date',label:'Fecha'},{value:'code',label:'Pedido'},{value:'customer',label:'Cliente'},{value:'status',label:'Estado'},{value:'total',label:'Total'}]} onValueChange={v=>{if(v!==sort.key)onSort(v);}}/></div><button type="button" onClick={()=>onSort(sort.key)} className="rounded-[10px] border border-neutral-200 bg-white px-3 py-2 text-xs font-medium focus-visible:outline-central-orange">{sort.descending?'Descendente':'Ascendente'}</button></div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:hidden">
        {orders.map((order) => <OrderCard key={order.id} order={order} onCancelOrder={onCancelOrder} onEditOrder={onEditOrder} onPaymentOrder={onPaymentOrder} businessTimeZone={businessTimeZone} />)}
      </div>

      <div className="hidden min-w-0 overflow-x-auto rounded-[20px] border border-neutral-200/75 bg-white xl:block">
        <table className="w-full min-w-[900px] table-fixed text-left text-[12px] text-neutral-700">
          <colgroup>
            <col className="w-[17%]" />
            <col className="w-[17%]" />
            <col className="w-[19%]" />
            <col className="w-[11%]" />
            <col className="w-[13%]" />
            <col className="w-[10%]" />
            <col className="w-[13%]" />
          </colgroup>
          <thead className="border-b border-neutral-100 bg-[#f8f8f9] text-[11px] font-medium text-neutral-500">
            <tr>
              <ReportSortableHeader label="Pedido" column="code" sort={sort} onSort={onSort} align="left"/>
              <ReportSortableHeader label="Cliente" column="customer" sort={sort} onSort={onSort} align="left"/>
              <th scope="col" className="px-4 py-3.5 font-medium">Productos</th>
              <ReportSortableHeader label="Estado" column="status" sort={sort} onSort={onSort} align="left"/>
              <ReportSortableHeader label="Fecha" column="date" sort={sort} onSort={onSort} align="left"/>
              <ReportSortableHeader label="Total" column="total" sort={sort} onSort={onSort} align="right"/>
              <th scope="col" className="px-2 py-3.5 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {orders.map((order) => {
              const products = order.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ');
              const delivery = order.deliveryMethod === 'delivery';

              return (
                <tr key={order.id} className={`transition-colors duration-200 motion-reduce:transition-none ${order.paymentPreference==='combinado'?'bg-[#fffbf4] hover:bg-[#fff6e7]':'hover:bg-[#fafafa]'}`}>
                  <td className="px-4 py-3.5 align-top">
                    <p className="truncate font-mono text-[12px] font-semibold tracking-[-.025em] text-central-ember" title={order.orderCode}>
                      {order.orderCode}
                    </p>
                    {order.paymentPreference==='combinado'&&<MixedPaymentLabel/>}
                    <p className="mt-1 truncate text-[11px] text-neutral-500" title={delivery ? order.address : 'Retiro en local'}>
                      {delivery ? order.address : 'Retiro en local'}
                    </p>
                    {order.deliveryMapsUrl ? (
                      <a href={order.deliveryMapsUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-central-ember transition-colors duration-200 motion-reduce:transition-none hover:text-central-orange">
                        Ver ubicación <ExternalLink size={11} />
                      </a>
                    ) : null}
                    {typeof order.deliveryDistanceKm === 'number' ? (
                      <p className="mt-1 text-[10px] text-neutral-500">Distancia aprox.: {order.deliveryDistanceKm.toFixed(1)} km</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3.5 align-top">
                    <p className="truncate text-[12px] font-semibold text-neutral-900" title={order.customerName}>{order.customerName}</p>
                    <p className="mt-1 truncate text-[11px] text-neutral-500" title={order.customerPhone}>{order.customerPhone}</p>
                  </td>
                  <td className="px-4 py-3.5 align-top text-[11px] leading-5 text-neutral-500">
                    <p className="line-clamp-3 break-words" title={products}>{products}</p>
                  </td>
                  <td className="px-3 py-3.5 align-top">
                    <OrderStatus order={order} />
                  </td>
                  <td className="px-4 py-3.5 align-top text-[11px] leading-5 text-neutral-500">
                    <p className="line-clamp-2" title={formatDateTime(order.createdAt)}>{formatDateTime(order.createdAt)}</p>
                  </td>
                  <td className="px-3 py-3.5 text-right align-top">
                    <p className="break-words text-[12px] font-semibold tabular-nums text-neutral-900">{formatCurrency(order.total)}</p>
                    {delivery ? (
                      <p className="mt-1 text-[10px] leading-4 text-neutral-500">
                        Envío: {order.deliveryCost > 0 ? formatCurrency(order.deliveryCost) : 'A confirmar'}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-2 py-3.5 text-right align-top">
                    <div className="flex flex-col items-end gap-2 ">
                      <PaymentOrderButton order={order} onPaymentOrder={onPaymentOrder} />
                      {isEditableToday(order, businessTimeZone) ? <EditOrderButton order={order} onEditOrder={onEditOrder} compact /> : null}
                      <CancelOrderButton order={order} onCancelOrder={onCancelOrder} compact />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

'use client';
import { ExternalLink } from 'lucide-react';
import { Modal } from '@/shared/components/ui/Modal';
import { formatRouteDuration } from '@/features/delivery/utils/delivery.utils';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import type { DeliveryHistoryItem } from '../types/delivery-management.types';
import { STATUS_LABELS, optionalDate, settlementLabel, statusClass } from '../utils/delivery-admin-presentation';

export function DeliveryHistoryDetailModal({ detail: historyDetail, onClose }: { detail: DeliveryHistoryItem | null; onClose: () => void }) {
  return (
      <Modal
        open={Boolean(historyDetail)}
        onClose={onClose}
        title={historyDetail ? `Detalle de reparto · ${historyDetail.orderCode}` : 'Detalle de reparto'}
        size="lg"
        theme="light"
      >
        {historyDetail ? (
          <div className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <section className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-neutral-900">Pedido</p>
                    <h3 className="mt-1 break-words text-[15px] font-semibold text-central-carbon">{historyDetail.orderCode} · {historyDetail.customerName}</h3>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClass(historyDetail.status)}`}>{STATUS_LABELS[historyDetail.status]}</span>
                </div>

                <div className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <div><p className="text-[11px] text-neutral-500">Teléfono</p><p className="break-words font-medium text-central-carbon">{historyDetail.customerPhone}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Estado comercial</p><p className="font-semibold capitalize text-central-carbon">{historyDetail.orderStatus.replaceAll('_', ' ')}</p></div>
                  <div className="sm:col-span-2"><p className="text-[11px] text-neutral-500">Dirección</p><p className="break-words font-medium text-central-carbon">{historyDetail.address || 'Sin dirección textual'}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Distancia por ruta</p><p className="break-words font-medium tabular-nums">{(historyDetail.routeDistanceKm ?? historyDetail.distanceKm) === null ? '—' : `${(historyDetail.routeDistanceKm ?? historyDetail.distanceKm)?.toFixed(2)} km`}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Tiempo estimado</p><p className="break-words font-medium tabular-nums">{formatRouteDuration(historyDetail.routeDurationSeconds)}</p></div>
                  {historyDetail.routeVia ? <div><p className="text-[11px] text-neutral-500">Ruta sugerida</p><p className="break-words font-medium tabular-nums">{historyDetail.routeVia}</p></div> : null}
                  {historyDetail.routeProvider ? <div><p className="text-[11px] text-neutral-500">Fuente de cálculo</p><p className="break-words font-medium tabular-nums">{historyDetail.routeProvider === 'serpapi_google_maps' ? 'Google Maps · SerpApi' : historyDetail.routeProvider}</p></div> : null}
                  {historyDetail.travelMode ? <div><p className="text-[11px] text-neutral-500">Modo</p><p className="break-words font-medium tabular-nums">{historyDetail.travelMode === 'two_wheeler' ? 'Moto' : historyDetail.travelMode}</p></div> : null}
                  <div><p className="text-[11px] text-neutral-500">Método de pago</p><p className="break-words font-medium tabular-nums">{historyDetail.paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Subtotal</p><p className="break-words font-medium tabular-nums">{formatCurrency(historyDetail.subtotal)}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Costo de envío</p><p className="break-words font-medium tabular-nums">{formatCurrency(historyDetail.deliveryFee)}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Total del pedido</p><p className="break-words font-medium tabular-nums">{formatCurrency(historyDetail.orderTotal)}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Efectivo a cobrar</p><p className="break-words font-medium tabular-nums">{formatCurrency(historyDetail.cashToCollect)}</p></div>
                </div>

                {historyDetail.mapsUrl ? (
                  <a href={historyDetail.mapsUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-central-orange hover:underline">
                    <ExternalLink size={13} /> Abrir ubicación del cliente en Google Maps
                  </a>
                ) : null}
              </section>

              <section className="min-w-0 border-t border-neutral-100 pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                <p className="text-[13px] font-semibold text-neutral-900">Repartidor y comisión</p>
                <div className="mt-3 space-y-3 text-sm">
                  <div><p className="text-[11px] text-neutral-500">Repartidor</p><p className="break-words font-medium text-central-carbon">{historyDetail.driverName}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Vehículo</p><p className="font-semibold capitalize">{historyDetail.vehicleType}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Comisión aplicada</p><p className="font-semibold text-emerald-700">{historyDetail.commissionPercent}% · {formatCurrency(historyDetail.commissionAmount)}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Liquidación</p><p className="break-words font-medium tabular-nums">{settlementLabel(historyDetail.settlementStatus)}</p></div>
                  <div><p className="text-[11px] text-neutral-500">Fecha de pago</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.settlementPaidAt)}</p></div>
                </div>
              </section>
            </div>

            <section className="border-t border-neutral-100 pt-4">
              <p className="text-[13px] font-semibold text-neutral-900">Tiempos del reparto</p>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px] sm:grid-cols-3">
                <div><p className="text-[11px] text-neutral-500">Asignado</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.assignedAt)}</p></div>
                <div><p className="text-[11px] text-neutral-500">Aceptado</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.acceptedAt)}</p></div>
                <div><p className="text-[11px] text-neutral-500">Retirado</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.pickedUpAt)}</p></div>
                <div><p className="text-[11px] text-neutral-500">En camino</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.inTransitAt)}</p></div>
                <div><p className="text-[11px] text-neutral-500">Entregado</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.deliveredAt)}</p></div>
                <div><p className="text-[11px] text-neutral-500">Rechazado</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.rejectedAt)}</p></div>
                <div><p className="text-[11px] text-neutral-500">Cancelado</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.cancelledAt)}</p></div>
                <div><p className="text-[11px] text-neutral-500">Pedido creado</p><p className="break-words font-medium tabular-nums">{optionalDate(historyDetail.orderCreatedAt)}</p></div>
              </div>
              {historyDetail.rejectionReason ? <p className="mt-3 border-l-2 border-red-300 pl-3 text-[12px] leading-5 text-red-700"><strong>Motivo de rechazo:</strong> {historyDetail.rejectionReason}</p> : null}
              {historyDetail.cancellationReason ? <p className="mt-3 border-l-2 border-red-300 pl-3 text-[12px] leading-5 text-red-700"><strong>Motivo de cancelación:</strong> {historyDetail.cancellationReason}</p> : null}
            </section>

            <section className="border-t border-neutral-100 pt-4">
              <p className="text-[13px] font-semibold text-neutral-900">Cronología registrada</p>
              <div className="mt-3 divide-y divide-neutral-100">
                {historyDetail.events.length ? historyDetail.events.map((event, index) => (
                  <div key={`${event.createdAt}-${index}`} className="flex items-start gap-3 py-3 sm:items-center">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-neutral-300" aria-hidden="true"/>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-neutral-900">{STATUS_LABELS[event.status]}</p>
                      {event.note ? <p className="mt-0.5 text-xs text-neutral-500">{event.note}</p> : null}
                    </div>
                    <p className="shrink-0 text-right text-[11px] text-neutral-500">{formatDateTime(event.createdAt)}</p>
                  </div>
                )) : <p className="text-sm text-neutral-500">No hay eventos adicionales registrados para esta asignación.</p>}
              </div>
            </section>
          </div>
        ) : null}
      </Modal>
  );
}

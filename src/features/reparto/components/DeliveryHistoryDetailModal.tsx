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
        size="xl"
        theme="light"
      >
        {historyDetail ? (
          <div className="space-y-5">
            <div className="grid gap-4 lg:grid-cols-3">
              <section className="rounded-sm border border-neutral-200 bg-neutral-50/60 p-4 lg:col-span-2">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-central-orange">Pedido</p>
                    <h3 className="mt-1 text-lg font-semibold text-central-carbon">{historyDetail.orderCode} · {historyDetail.customerName}</h3>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusClass(historyDetail.status)}`}>{STATUS_LABELS[historyDetail.status]}</span>
                </div>

                <div className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <div><p className="text-xs text-neutral-400">Teléfono</p><p className="font-semibold text-central-carbon">{historyDetail.customerPhone}</p></div>
                  <div><p className="text-xs text-neutral-400">Estado comercial</p><p className="font-semibold capitalize text-central-carbon">{historyDetail.orderStatus.replaceAll('_', ' ')}</p></div>
                  <div className="sm:col-span-2"><p className="text-xs text-neutral-400">Dirección</p><p className="font-semibold text-central-carbon">{historyDetail.address || 'Sin dirección textual'}</p></div>
                  <div><p className="text-xs text-neutral-400">Distancia por ruta</p><p className="font-semibold">{(historyDetail.routeDistanceKm ?? historyDetail.distanceKm) === null ? '—' : `${(historyDetail.routeDistanceKm ?? historyDetail.distanceKm)?.toFixed(2)} km`}</p></div>
                  <div><p className="text-xs text-neutral-400">Tiempo estimado</p><p className="font-semibold">{formatRouteDuration(historyDetail.routeDurationSeconds)}</p></div>
                  {historyDetail.routeVia ? <div><p className="text-xs text-neutral-400">Ruta sugerida</p><p className="font-semibold">{historyDetail.routeVia}</p></div> : null}
                  {historyDetail.routeProvider ? <div><p className="text-xs text-neutral-400">Fuente de cálculo</p><p className="font-semibold">{historyDetail.routeProvider === 'serpapi_google_maps' ? 'Google Maps · SerpApi' : historyDetail.routeProvider}</p></div> : null}
                  {historyDetail.travelMode ? <div><p className="text-xs text-neutral-400">Modo</p><p className="font-semibold">{historyDetail.travelMode === 'two_wheeler' ? 'Moto' : historyDetail.travelMode}</p></div> : null}
                  <div><p className="text-xs text-neutral-400">Método de pago</p><p className="font-semibold">{historyDetail.paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'}</p></div>
                  <div><p className="text-xs text-neutral-400">Subtotal</p><p className="font-semibold">{formatCurrency(historyDetail.subtotal)}</p></div>
                  <div><p className="text-xs text-neutral-400">Costo de envío</p><p className="font-semibold">{formatCurrency(historyDetail.deliveryFee)}</p></div>
                  <div><p className="text-xs text-neutral-400">Total del pedido</p><p className="font-semibold">{formatCurrency(historyDetail.orderTotal)}</p></div>
                  <div><p className="text-xs text-neutral-400">Efectivo a cobrar</p><p className="font-semibold">{formatCurrency(historyDetail.cashToCollect)}</p></div>
                </div>

                {historyDetail.mapsUrl ? (
                  <a href={historyDetail.mapsUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-central-orange hover:underline">
                    <ExternalLink size={13} /> Abrir ubicación del cliente en Google Maps
                  </a>
                ) : null}
              </section>

              <section className="border-b border-neutral-100 px-1 py-4 last:border-b-0 sm:px-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-central-orange">Repartidor y comisión</p>
                <div className="mt-3 space-y-3 text-sm">
                  <div><p className="text-xs text-neutral-400">Repartidor</p><p className="font-semibold text-central-carbon">{historyDetail.driverName}</p></div>
                  <div><p className="text-xs text-neutral-400">Vehículo</p><p className="font-semibold capitalize">{historyDetail.vehicleType}</p></div>
                  <div><p className="text-xs text-neutral-400">Comisión aplicada</p><p className="font-semibold text-emerald-700">{historyDetail.commissionPercent}% · {formatCurrency(historyDetail.commissionAmount)}</p></div>
                  <div><p className="text-xs text-neutral-400">Liquidación</p><p className="font-semibold">{settlementLabel(historyDetail.settlementStatus)}</p></div>
                  <div><p className="text-xs text-neutral-400">Fecha de pago</p><p className="font-semibold">{optionalDate(historyDetail.settlementPaidAt)}</p></div>
                </div>
              </section>
            </div>

            <section className="border-b border-neutral-100 px-1 py-4 last:border-b-0 sm:px-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-central-orange">Tiempos del reparto</p>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div><p className="text-xs text-neutral-400">Asignado</p><p className="font-semibold">{optionalDate(historyDetail.assignedAt)}</p></div>
                <div><p className="text-xs text-neutral-400">Aceptado</p><p className="font-semibold">{optionalDate(historyDetail.acceptedAt)}</p></div>
                <div><p className="text-xs text-neutral-400">Retirado</p><p className="font-semibold">{optionalDate(historyDetail.pickedUpAt)}</p></div>
                <div><p className="text-xs text-neutral-400">En camino</p><p className="font-semibold">{optionalDate(historyDetail.inTransitAt)}</p></div>
                <div><p className="text-xs text-neutral-400">Entregado</p><p className="font-semibold">{optionalDate(historyDetail.deliveredAt)}</p></div>
                <div><p className="text-xs text-neutral-400">Rechazado</p><p className="font-semibold">{optionalDate(historyDetail.rejectedAt)}</p></div>
                <div><p className="text-xs text-neutral-400">Cancelado</p><p className="font-semibold">{optionalDate(historyDetail.cancelledAt)}</p></div>
                <div><p className="text-xs text-neutral-400">Pedido creado</p><p className="font-semibold">{optionalDate(historyDetail.orderCreatedAt)}</p></div>
              </div>
              {historyDetail.rejectionReason ? <p className="mt-3 rounded-sm bg-red-50 p-3 text-xs text-red-700"><strong>Motivo de rechazo:</strong> {historyDetail.rejectionReason}</p> : null}
              {historyDetail.cancellationReason ? <p className="mt-3 rounded-sm bg-red-50 p-3 text-xs text-red-700"><strong>Motivo de cancelación:</strong> {historyDetail.cancellationReason}</p> : null}
            </section>

            <section className="border-b border-neutral-100 px-1 py-4 last:border-b-0 sm:px-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-central-orange">Cronología registrada</p>
              <div className="mt-3 space-y-2">
                {historyDetail.events.length ? historyDetail.events.map((event, index) => (
                  <div key={`${event.createdAt}-${index}`} className="flex flex-col gap-1 rounded-sm bg-neutral-50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-central-carbon">{STATUS_LABELS[event.status]}</p>
                      {event.note ? <p className="mt-0.5 text-xs text-neutral-500">{event.note}</p> : null}
                    </div>
                    <p className="shrink-0 text-xs text-neutral-400">{formatDateTime(event.createdAt)}</p>
                  </div>
                )) : <p className="text-sm text-neutral-500">No hay eventos adicionales registrados para esta asignación.</p>}
              </div>
            </section>
          </div>
        ) : null}
      </Modal>
  );
}

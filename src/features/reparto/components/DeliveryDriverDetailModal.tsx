'use client';
import { Check, Navigation, Phone } from 'lucide-react';
import Skeleton from 'react-loading-skeleton';
import { Modal } from '@/shared/components/ui/Modal';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import { formatRouteDuration } from '@/features/delivery/utils/delivery.utils';
import type { DeliveryDriverDeliveryDetail } from '../types/delivery-management.types';

function DetailRow({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[#E5E5EA] px-4 py-3.5 last:border-b-0">
      <span className="text-[13px] text-[#8E8E93]">{label}</span>
      <span className="text-right text-[14px] font-medium text-[#1C1C1E]" style={accent ? { color: accent } : undefined}>{value}</span>
    </div>
  );
}

export function DeliveryDriverDetailModal({ detail, loading, open, onClose }: { detail: DeliveryDriverDeliveryDetail | null; loading: boolean; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Detalle de entrega" theme="light" size="md" panelClassName="!bg-[#F2F2F7] !rounded-[24px]">
      {loading || !detail ? (
        <div role="status" aria-label="Cargando detalle de entrega" className="space-y-4">
          <div className="rounded-[24px] bg-white p-5"><Skeleton width="35%" height={12}/><Skeleton width="75%" height={26}/><Skeleton width="50%" height={14}/><Skeleton height={40} className="mt-4"/></div>
          {Array.from({ length: 3 }, (_, index) => <div key={index} className="rounded-[22px] bg-white p-4"><Skeleton width="35%" height={13}/><Skeleton count={4} height={25}/></div>)}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-[24px] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-[#8E8E93]">{detail.orderCode}</p>
                <h3 className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-[#1C1C1E]">{detail.customerName}</h3>
                <p className="mt-1 text-[13px] text-[#8E8E93]">Entregado {formatDateTime(detail.deliveredAt)}</p>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#EAF8EE] text-[#34C759]"><Check size={18} /></span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <a href={`tel:${detail.customerPhone}`} className="inline-flex h-10 items-center justify-center gap-2 rounded-[13px] bg-[#F2F2F7] text-[13px] font-medium text-[#007AFF]"><Phone size={14} /> Llamar</a>
              {detail.mapsUrl ? <a href={detail.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-[13px] bg-[#F2F2F7] text-[13px] font-medium text-[#007AFF]"><Navigation size={14} /> Ubicación</a> : <span className="inline-flex h-10 items-center justify-center gap-2 rounded-[13px] bg-[#F2F2F7] text-[13px] text-[#AEAEB2]"><Navigation size={14} /> Sin mapa</span>}
            </div>
          </div>

          <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
            <div className="px-4 pb-2 pt-4"><p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8E8E93]">Destino</p></div>
            <DetailRow label="Dirección" value={detail.address || 'Ubicación enviada por GPS'} />
            <DetailRow label="Distancia por ruta" value={`${(detail.routeDistanceKm ?? detail.distanceKm)?.toFixed(1) ?? '—'} km`} />
            {typeof detail.routeDurationSeconds === 'number' ? <DetailRow label="Tiempo estimado" value={formatRouteDuration(detail.routeDurationSeconds)} /> : null}
            {detail.routeVia ? <DetailRow label="Ruta sugerida" value={detail.routeVia} /> : null}
            {detail.travelMode ? <DetailRow label="Modo de cálculo" value={detail.travelMode === 'two_wheeler' ? 'Moto' : detail.travelMode} /> : null}
            {detail.routeProvider ? <DetailRow label="Fuente de ruta" value={detail.routeProvider === 'serpapi_google_maps' ? 'Google Maps · SerpApi' : detail.routeProvider} /> : null}
          </div>

          <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
            <div className="px-4 pb-2 pt-4"><p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8E8E93]">Importes</p></div>
            <DetailRow label="Subtotal" value={formatCurrency(detail.subtotal)} />
            <DetailRow label="Envío" value={formatCurrency(detail.deliveryFee)} />
            <DetailRow label="Total del pedido" value={formatCurrency(detail.orderTotal)} />
            <DetailRow label="Forma de pago" value={detail.paymentMethod === 'efectivo' ? 'Efectivo' : 'Transferencia'} />
            {detail.paymentMethod === 'efectivo' ? <DetailRow label="Efectivo cobrado" value={formatCurrency(detail.cashToCollect)} /> : null}
            <DetailRow label={`Tu comisión · ${detail.commissionPercent}%`} value={`+${formatCurrency(detail.commissionAmount)}`} accent="#34C759" />
          </div>

          <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
            <div className="px-4 pb-2 pt-4"><p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8E8E93]">Recorrido del pedido</p></div>
            <DetailRow label="Asignado" value={formatDateTime(detail.assignedAt)} />
            {detail.acceptedAt ? <DetailRow label="Aceptado" value={formatDateTime(detail.acceptedAt)} /> : null}
            {detail.pickedUpAt ? <DetailRow label="Retirado" value={formatDateTime(detail.pickedUpAt)} /> : null}
            {detail.inTransitAt ? <DetailRow label="En camino" value={formatDateTime(detail.inTransitAt)} /> : null}
            <DetailRow label="Entregado" value={formatDateTime(detail.deliveredAt)} accent="#34C759" />
          </div>

          {detail.notes ? (
            <div className="rounded-[22px] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8E8E93]">Observaciones</p>
              <p className="mt-2 text-[13px] leading-5 text-[#3A3A3C]">{detail.notes}</p>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}


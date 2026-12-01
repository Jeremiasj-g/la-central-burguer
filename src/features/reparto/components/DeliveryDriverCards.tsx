'use client';
import { ChevronRight, MapPin, Navigation, Phone, XCircle } from 'lucide-react';
import { AnimatedFormattedValue } from '@/shared/components/ui/AnimatedValue';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import { formatRouteDuration } from '@/features/delivery/utils/delivery.utils';
import type { DeliveryAssignmentStatus, DeliveryDriverAssignment } from '../types/delivery-management.types';
import { DELIVERY_STEPS, NEXT_STATUS, STATUS_LABELS, STATUS_META } from '../utils/delivery-driver-presentation';

export function SummaryCard({
  icon: Icon,
  label,
  value,
  helper,
}: {
  icon?: React.ComponentType<{ size?: number }>;
  label: string;
  value: string;
  helper: string;
}) {
  const isPrimary = label === 'Hoy';

  if (isPrimary) {
    return (
      <article className="order-first col-span-3 px-1 pb-3 pt-2 sm:col-span-6 sm:pb-4 sm:pt-3">
        <p className="text-[13px] font-medium text-[#8E8E93]">Hoy</p>
        <p className="mt-1 text-[46px] font-semibold leading-none tracking-[-0.055em] text-[#00A86B] sm:text-[54px]">
          <AnimatedFormattedValue value={value} duration={950} />
        </p>
        <p className="mt-2 text-[13px] text-[#8E8E93]">{helper}</p>
      </article>
    );
  }

  return (
    <article className="col-span-1 min-w-0 rounded-[18px] border border-black/[0.045] bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.025),0_8px_24px_rgba(0,0,0,0.025)] sm:col-span-2 sm:p-4">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[10px] font-medium text-[#8E8E93] sm:text-[11px]">{label}</p>
          <p className="mt-1.5 truncate text-[18px] font-semibold tracking-[-0.035em] text-[#1C1C1E] sm:text-[21px]">
            <AnimatedFormattedValue value={value} />
          </p>
          <p className="mt-1 text-[10px] leading-3.5 text-[#8E8E93] sm:text-[11px] sm:leading-4">{helper}</p>
        </div>
        {Icon ? (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FFF5E8] text-[#FF9500] sm:h-9 sm:w-9">
            <Icon size={15} />
          </span>
        ) : null}
      </div>
    </article>
  );
}

function DeliveryProgress({ status }: { status: DeliveryAssignmentStatus }) {
  const currentIndex = DELIVERY_STEPS.findIndex((step) => step.status === status);
  const meta = STATUS_META[status];

  return (
    <div className="rounded-[18px] bg-[#F2F2F7] px-3 py-3.5">
      <div className="flex items-start">
        {DELIVERY_STEPS.map((step, index) => {
          const done = currentIndex >= 0 && index <= currentIndex;
          const current = index === currentIndex;
          return (
            <div key={step.status} className="relative flex min-w-0 flex-1 flex-col items-center">
              {index > 0 ? (
                <span
                  className="absolute right-1/2 top-[5px] h-[2px] w-full -translate-y-1/2"
                  style={{ backgroundColor: done ? meta.accent : '#D1D1D6' }}
                />
              ) : null}
              <span
                className="relative z-10 grid h-[11px] w-[11px] place-items-center rounded-full border-2"
                style={{
                  borderColor: done ? meta.accent : '#C7C7CC',
                  backgroundColor: current ? meta.accent : done ? '#FFFFFF' : '#F2F2F7',
                }}
              >
                {done && !current ? <span className="h-[3px] w-[3px] rounded-full" style={{ backgroundColor: meta.accent }} /> : null}
              </span>
              <span
                className="mt-2 max-w-[64px] text-center text-[9px] leading-3"
                style={{ color: current ? meta.accent : done ? '#636366' : '#AEAEB2', fontWeight: current ? 600 : 400 }}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AssignmentCard({
  item,
  busy,
  onAdvance,
  onReject,
}: {
  item: DeliveryDriverAssignment;
  busy: boolean;
  onAdvance: (item: DeliveryDriverAssignment) => void;
  onReject: (item: DeliveryDriverAssignment) => void;
}) {
  const transition = NEXT_STATUS[item.status];
  const meta = STATUS_META[item.status];

  return (
    <article className="overflow-hidden rounded-[26px] border border-black/[0.05] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025),0_14px_40px_rgba(0,0,0,0.035)]">
      <div className="px-5 pb-4 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#8E8E93]">{item.orderCode}</p>
            <h2 className="mt-1 truncate text-[20px] font-semibold tracking-[-0.025em] text-[#1C1C1E]">{item.customerName}</h2>
            <p className="mt-1 text-[12px] text-[#8E8E93]">Asignado {formatDateTime(item.assignedAt)}</p>
          </div>
          <span
            className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium"
            style={{ color: meta.accent, backgroundColor: meta.soft }}
          >
            {STATUS_LABELS[item.status]}
          </span>
        </div>
      </div>

      <div className="h-px bg-[#E5E5EA]" />

      <div className="space-y-4 p-5">
        <DeliveryProgress status={item.status} />

        <div className="rounded-[18px] bg-[#F2F2F7] px-4 py-3.5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[#007AFF] shadow-sm">
              <MapPin size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] text-[#8E8E93]">Destino</p>
              <p className="mt-0.5 break-words text-[14px] font-medium leading-5 text-[#1C1C1E]">{item.address || 'Ubicación enviada por GPS'}</p>
              <p className="mt-1 text-[12px] font-medium text-[#1C1C1E]">
                Ruta: {(item.routeDistanceKm ?? item.distanceKm)?.toFixed(1) ?? '—'} km
                {typeof item.routeDurationSeconds === 'number' ? ` · ${formatRouteDuration(item.routeDurationSeconds)}` : ''}
              </p>
              {item.routeVia ? <p className="mt-0.5 truncate text-[11px] text-[#8E8E93]">Vía {item.routeVia}</p> : null}
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-[18px] bg-[#F2F2F7]">
          <div className="grid grid-cols-2 divide-x divide-[#D1D1D6]">
            <div className="p-3.5">
              <p className="text-[11px] text-[#8E8E93]">Cobro al cliente</p>
              <p className="mt-1 text-[14px] font-semibold text-[#1C1C1E]">
                {item.cashToCollect > 0 ? formatCurrency(item.cashToCollect) : 'Transferencia verificada'}
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-[11px] text-[#8E8E93]">Tu comisión · {item.commissionPercent}%</p>
              <p className="mt-1 text-[14px] font-semibold text-[#34C759]">{formatCurrency(item.commissionAmount)}</p>
            </div>
          </div>
        </div>

        {item.notes ? (
          <div className="rounded-[18px] bg-[#FFF7E8] px-4 py-3 text-[12px] leading-5 text-[#8A5A00]">
            <span className="font-medium">Observación:</span> {item.notes}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={`tel:${item.customerPhone}`}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-[14px] bg-[#F2F2F7] text-[14px] font-medium text-[#007AFF] transition active:scale-[0.98]"
          >
            <Phone size={15} /> Llamar
          </a>
          {item.mapsUrl ? (
            <a
              href={item.mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[14px] bg-[#F2F2F7] text-[14px] font-medium text-[#007AFF] transition active:scale-[0.98]"
            >
              <Navigation size={15} /> Navegar
            </a>
          ) : (
            <span className="inline-flex h-11 items-center justify-center gap-2 rounded-[14px] bg-[#F2F2F7] text-[14px] text-[#AEAEB2]">
              <Navigation size={15} /> Sin mapa
            </span>
          )}
        </div>

        {transition ? (
          <button
            type="button"
            onClick={() => onAdvance(item)}
            disabled={busy}
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[15px] text-[15px] font-semibold text-white shadow-sm transition duration-200 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
            style={{ backgroundColor: meta.accent }}
          >
            {busy ? 'Actualizando…' : <>{transition.label}<ChevronRight size={17} /></>}
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => onReject(item)}
          disabled={busy}
          className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] text-[12px] font-medium text-[#FF3B30] transition active:bg-[#FFF0EF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <XCircle size={15} /> Cliente rechazó el pedido
        </button>
      </div>
    </article>
  );
}


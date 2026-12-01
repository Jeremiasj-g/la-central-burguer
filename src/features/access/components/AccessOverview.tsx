import { Users } from 'lucide-react';

export function AccessOverview({
  totalUsers,
  activeUsers,
  pendingUsers,
  deliveryUsers,
  totalRoles,
  customRoles,
}: {
  totalUsers: number;
  activeUsers: number;
  pendingUsers: number;
  deliveryUsers: number;
  totalRoles: number;
  customRoles: number;
}) {
  return (
    <section aria-label="Resumen de accesos" className="relative flex min-w-0 flex-col justify-between overflow-hidden rounded-[23px] bg-[#191b20] px-5 py-6 text-white sm:px-7 sm:py-7">
      <div className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full bg-central-orange/10 blur-[60px]" aria-hidden="true" />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[.12em] text-white/70">Tu equipo</p>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] border border-white/10 bg-white/[.08] text-white/80">
          <Users size={20} strokeWidth={1.7} />
        </span>
      </div>
      <div className="relative mt-5 flex flex-wrap items-end gap-x-3 gap-y-1">
        <p className="text-[clamp(2.65rem,4vw,3.8rem)] font-semibold leading-none tracking-[-.06em] [font-variant-numeric:tabular-nums]">{activeUsers}</p>
        <p className="pb-1 text-[12px] text-white/70">de {totalUsers} usuarios registrados</p>
      </div>
      <div className="relative mt-7 grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
        <div>
          <p className="text-[11px] text-white/65">Por activar</p>
          <p className="mt-1 text-[21px] font-semibold tracking-[-.04em] text-[#ffd2a9]">{pendingUsers}</p>
        </div>
        <div>
          <p className="text-[11px] text-white/65">Delivery</p>
          <p className="mt-1 text-[21px] font-semibold tracking-[-.04em]">{deliveryUsers}</p>
        </div>
        <div>
          <p className="text-[11px] text-white/65">Roles</p>
          <p className="mt-1 text-[21px] font-semibold tracking-[-.04em]">{totalRoles}</p>
          <p className="mt-0.5 text-[10px] text-white/65">{customRoles} personalizados</p>
        </div>
      </div>
    </section>
  );
}


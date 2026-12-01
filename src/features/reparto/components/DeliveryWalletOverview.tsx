import { BadgeDollarSign, CircleHelp } from 'lucide-react';
import { formatCurrency } from '@/shared/utils/format.utils';

export function DeliveryWalletOverview({
  cashPending,
  pendingCommission,
  onExplainCash,
  onExplainCommissions,
}: {
  cashPending: number;
  pendingCommission: number;
  onExplainCash: () => void;
  onExplainCommissions: () => void;
}) {
  return (
    <section aria-label="Resumen financiero de reparto" className="relative flex min-w-0 flex-col overflow-hidden rounded-[23px] bg-[#191b20] px-5 py-6 text-white shadow-soft sm:px-7 sm:py-7 lg:min-h-[235px]">
      <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-central-orange/10 blur-[55px]" aria-hidden="true" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[.12em] text-white/45">Saldo de repartos</p>
          <p className="mt-1 text-[12px] text-white/70">Efectivo pendiente de rendición</p>
        </div>
        <button
          type="button"
          onClick={onExplainCash}
          title="Ver de qué pedidos sale el efectivo pendiente"
          aria-label="Explicar efectivo pendiente y ver pedidos"
          className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[.08] text-white/80 transition-colors duration-200 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
        >
          <CircleHelp size={20} strokeWidth={1.7} />
        </button>
      </div>
      <p className="relative mt-5 break-words text-[clamp(2.5rem,4vw,3.65rem)] font-semibold leading-none tracking-[-.055em] [font-variant-numeric:tabular-nums]">
        {formatCurrency(cashPending)}
      </p>
      <p className="relative mt-2 text-[11px] leading-5 text-white/50">Acumulado de entregas sin liquidación pagada, incluso de días anteriores.</p>
      <div className="relative mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-white/70">
          <BadgeDollarSign size={15} className="text-central-orange" /> Comisiones pendientes
          <button
            type="button"
            onClick={onExplainCommissions}
            title="Cómo se calculan las comisiones pendientes"
            aria-label="Explicar comisiones pendientes"
            className="grid h-9 w-9 place-items-center rounded-full text-white/55 transition-colors duration-200 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          ><CircleHelp size={15} /></button>
        </span>
        <span className="text-[19px] font-semibold tracking-[-.035em] text-[#c7f0d7] [font-variant-numeric:tabular-nums]">
          {formatCurrency(pendingCommission)}
        </span>
      </div>
    </section>
  );
}


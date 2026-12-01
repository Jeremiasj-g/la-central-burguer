'use client';
import { Bike, Car, Edit3, ShieldCheck, Users } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { formatCurrency } from '@/shared/utils/format.utils';
import type { DeliveryDriver } from '../types/delivery-management.types';
import { DeliveryEmptyState } from './DeliveryEmptyState';

const action = '!h-9 !rounded-[11px] !px-3 !text-[12px] !font-medium !shadow-none motion-reduce:transition-none';
const vehicles = { moto: 'Moto', auto: 'Auto', bici: 'Bicicleta', otro: 'Otro vehículo' } as const;

export function DeliveryTeam({ drivers, total, busy, onEdit, onPassword, onToggle }: {
  drivers: DeliveryDriver[]; total: number; busy: boolean;
  onEdit: (driver: DeliveryDriver) => void; onPassword: (driver: DeliveryDriver) => void; onToggle: (driver: DeliveryDriver) => void;
}) {
  return (
    <section className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-neutral-900">Equipo de reparto</h2>
        <span className="text-[12px] tabular-nums text-neutral-500">{drivers.length} de {total} repartidores</span>
      </header>
      {drivers.length ? <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {drivers.map((driver) => {
          const Icon = driver.vehicleType === 'auto' ? Car : Bike;
          return <article key={driver.id} className="flex min-w-0 flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-600"><Icon size={19} strokeWidth={1.7}/></span>
                <div className="min-w-0"><h3 className="break-words text-[14px] font-semibold text-neutral-900">{driver.fullName}</h3><p className="break-all text-[12px] text-neutral-500">{driver.email || 'Sin email'}</p></div>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${driver.active ? 'bg-emerald-50 text-emerald-800' : 'bg-neutral-100 text-neutral-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${driver.active ? 'bg-emerald-600' : 'bg-neutral-400'}`}/>{driver.active ? 'Activo' : 'Inactivo / pendiente'}</span>
            </div>
            <p className="mt-3 text-[12px] text-neutral-500">{vehicles[driver.vehicleType]}{driver.phone ? ` · ${driver.phone}` : ''}</p>
            <dl className="my-4 grid grid-cols-3 gap-2 border-y border-neutral-100 py-4">
              <div className="min-w-0"><dt className="text-[11px] text-neutral-500">Comisión</dt><dd className="mt-1 break-words text-[15px] font-semibold tabular-nums text-neutral-900">{driver.commissionPercent === null ? '—' : `${driver.commissionPercent}%`}</dd></div>
              <div className="min-w-0"><dt className="text-[11px] text-neutral-500">En curso</dt><dd className="mt-1 text-[15px] font-semibold tabular-nums text-neutral-900">{driver.activeAssignments}</dd></div>
              <div className="min-w-0"><dt className="text-[11px] text-neutral-500">Por liquidar</dt><dd className="mt-1 break-words text-[15px] font-semibold tabular-nums text-neutral-900">{formatCurrency(driver.pendingCommission)}</dd></div>
            </dl>
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="secondary" className={action} disabled={busy} onClick={() => onEdit(driver)}><Edit3 size={14}/> Editar</Button>
              {driver.active ? <Button type="button" size="sm" variant="secondary" className={action} disabled={busy} onClick={() => onPassword(driver)}><ShieldCheck size={14}/> Clave</Button> : null}
              <Button type="button" size="sm" variant={driver.active ? 'secondary' : 'dark'} className={action + (driver.active ? ' !text-red-700 hover:!bg-red-50' : ' !bg-[#191b20]')} disabled={busy} onClick={() => onToggle(driver)}>{driver.active ? 'Desactivar' : 'Activar'}</Button>
            </div>
          </article>;
        })}
      </div> : <div className="rounded-2xl border border-neutral-200/80 bg-white"><DeliveryEmptyState icon={Users} title="No hay repartidores que coincidan" description="Probá con otro término de búsqueda."/></div>}
    </section>
  );
}

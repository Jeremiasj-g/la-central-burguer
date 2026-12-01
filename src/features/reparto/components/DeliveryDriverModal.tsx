'use client';
import { useRef, useState } from 'react';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { MailCheck } from 'lucide-react';
import { toast } from 'react-toastify';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { saveDeliveryDriver } from '../services/delivery-admin.service';
import type { DeliveryDriver, DriverFormPayload, DeliveryVehicleType } from '../types/delivery-management.types';

const fieldClass = 'h-10 w-full rounded-[11px] border border-neutral-200/70 bg-[#f7f7f9] px-3 text-[13px] font-normal text-neutral-900 outline-none transition duration-200 focus:border-central-orange/40 focus:bg-white focus:ring-2 focus:ring-central-orange/10';
const labelClass = 'mb-1.5 block text-[11px] font-medium text-neutral-500';

const VEHICLE_OPTIONS = [
  { value: 'moto', label: 'Moto' },
  { value: 'auto', label: 'Auto' },
  { value: 'bici', label: 'Bicicleta' },
  { value: 'otro', label: 'Otro' },
] as const;

export function DeliveryDriverModal({ driver, onClose, onSaved }: { driver?: DeliveryDriver; onClose: () => void; onSaved: () => void }) {
  const [initialForm] = useState<DriverFormPayload>(() => ({
    driverId: driver?.id,
    fullName: driver?.fullName ?? '',
    email: driver?.email ?? '',
    phone: driver?.phone ?? '',
    vehicleType: driver?.vehicleType ?? 'moto',
    commissionPercent: driver?.commissionPercent ?? 30,
  }));
  const [form, setForm] = useState(initialForm);
  const [commission, setCommission] = useState<number | undefined>(initialForm.commissionPercent);
  const savingRef = useRef(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initialForm) || commission !== initialForm.commissionPercent;
  const requestNavigation = useAdminUnsavedChanges(dirty);
  const close = () => { if (!savingRef.current) requestNavigation(onClose); };
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (savingRef.current) return;
    if (commission === undefined || !Number.isFinite(commission) || commission < 0 || commission > 100) {
      toast.warning('La comisión debe estar entre 0% y 100%.');
      return;
    }

    if (!form.fullName.trim() || !form.email.trim()) { toast.warning('Completá el nombre y el email.'); return; }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveDeliveryDriver({ ...form, fullName: form.fullName.trim(), email: form.email.trim(), phone: form.phone.trim(), commissionPercent: commission });
      toast.success(driver ? 'Repartidor actualizado.' : 'Invitación enviada. El repartidor deberá verificar su email y crear su contraseña.');
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el repartidor.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={close} title={driver ? 'Editar repartidor' : 'Invitar repartidor'} size="md" theme="light">
      <form onSubmit={submit}>
        <div className="mb-5 rounded-sm border border-central-orange/15 bg-central-orange/[.05] p-3 text-xs leading-5 text-neutral-600">
          {driver
            ? 'La cuenta de acceso, los datos operativos y la tarifa se gestionan por separado para conservar el historial de entregas y comisiones.'
            : 'Se enviará una invitación al email indicado. El repartidor verificará su correo y elegirá su propia contraseña antes de quedar disponible para recibir pedidos.'}
        </div>
        {!driver ? (
          <div className="mb-4 flex items-start gap-3 rounded-sm border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-700"><MailCheck size={17} className="mt-0.5 shrink-0" /><span>No necesitás comunicarle una contraseña temporal. La activación se completa desde el correo de invitación.</span></div>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className={labelClass}>Nombre y apellido</span>
            <input className={fieldClass} placeholder="Nombre y apellido" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
          </label>
          <label>
            <span className={labelClass}>Email de acceso</span>
            <input type="email" className={fieldClass} placeholder="nombre@correo.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          </label>
          <label>
            <span className={labelClass}>Teléfono</span>
            <input className={fieldClass} placeholder="Número de teléfono" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          </label>
          <div>
            <span className={labelClass}>Vehículo</span>
            <Select
              variant="light"
              value={form.vehicleType}
              options={VEHICLE_OPTIONS}
              onValueChange={(value) => setForm({ ...form, vehicleType: value as DeliveryVehicleType })}
              aria-label="Tipo de vehículo"
            />
          </div>
          <label>
            <span className={labelClass}>Comisión sobre el envío (%)</span>
            <NumericInput
              kind="decimal" maxDecimals={2} min={0} max={100}
              className={fieldClass}
              value={commission}
              onValueChange={setCommission}
              placeholder="Ej.: 30"
              required
            />
          </label>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={close} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? (driver ? 'Guardando…' : 'Enviando…') : driver ? 'Guardar cambios' : 'Enviar invitación'}</Button>
        </div>
      </form>
    </Modal>
  );
}


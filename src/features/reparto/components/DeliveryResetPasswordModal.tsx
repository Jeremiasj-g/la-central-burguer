'use client';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { PasswordInput } from '@/shared/components/ui/PasswordInput';
import { resetDeliveryDriverPassword } from '../services/delivery-admin.service';
import type { DeliveryDriver } from '../types/delivery-management.types';

const actionClass = '!h-9 !rounded-[11px] !px-3.5 !text-[12px] !font-medium !shadow-none motion-reduce:transition-none';

export function DeliveryResetPasswordModal({ driver, onClose }: { driver: DeliveryDriver; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const requestNavigation = useAdminUnsavedChanges(password.length > 0);
  const close = () => { if (!savingRef.current) requestNavigation(onClose); };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (savingRef.current) return;
    if (password.length < 8) { toast.warning('La contraseña debe tener al menos 8 caracteres.'); return; }
    savingRef.current = true;
    setSaving(true);
    try {
      await resetDeliveryDriverPassword(driver.id, password);
      toast.success('Contraseña actualizada.');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  return (
    <Modal open onClose={close} title="Cambiar contraseña" size="sm" theme="light">
      <form onSubmit={submit}>
        <div className="mb-5"><p className="text-[14px] font-semibold text-neutral-900">{driver.fullName}</p>{driver.email ? <p className="mt-0.5 break-all text-[12px] text-neutral-500">{driver.email}</p> : null}<p className="mt-3 text-[12px] leading-5 text-neutral-600">La nueva contraseña se aplicará inmediatamente al acceso del repartidor.</p></div>
        <label><span className="mb-1.5 block text-[12px] font-medium text-neutral-700">Nueva contraseña</span><PasswordInput variant="light" className="h-10 w-full rounded-[11px] border border-neutral-200/70 bg-[#f7f7f9] px-3 text-[13px] font-normal text-neutral-900 outline-none transition-colors duration-200 focus:border-central-orange/40 focus:bg-white focus:ring-2 focus:ring-central-orange/10 !pr-11" minLength={8} required disabled={saving} value={password} onChange={(event) => setPassword(event.target.value)} autoFocus autoComplete="new-password" placeholder="Mínimo 8 caracteres" /></label>
        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-neutral-100 pt-4 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" className={actionClass} onClick={close} disabled={saving}>Cancelar</Button><Button type="submit" className={actionClass} disabled={saving || password.length < 8}>{saving ? 'Guardando…' : 'Guardar contraseña'}</Button></div>
      </form>
    </Modal>
  );
}

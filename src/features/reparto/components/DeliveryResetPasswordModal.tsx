'use client';
import { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { PasswordInput } from '@/shared/components/ui/PasswordInput';
import { resetDeliveryDriverPassword } from '../services/delivery-admin.service';
import type { DeliveryDriver } from '../types/delivery-management.types';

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
        <p className="mb-4 text-sm leading-6 text-neutral-600">Definí una nueva contraseña para <strong>{driver.fullName}</strong>. El cambio se aplica inmediatamente al acceso del repartidor.</p>
        <label><span className="mb-1.5 block text-[11px] font-medium text-neutral-500">Nueva contraseña</span><PasswordInput variant="light" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} autoFocus autoComplete="new-password" placeholder="Mínimo 8 caracteres" /></label>
        <div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={close} disabled={saving}>Cancelar</Button><Button type="submit" disabled={saving || password.length < 8}>{saving ? 'Guardando…' : 'Guardar contraseña'}</Button></div>
      </form>
    </Modal>
  );
}

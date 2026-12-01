'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Select } from '@/shared/components/ui/Select';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { adminTabListClass, adminTabClass } from '@/shared/components/ui/admin-tab.styles';
import { AccessOverview } from '../components/AccessOverview';
import { UserCard, UserTableRow, RoleCard } from '../components/AccessDirectoryViews';
import { useAccessDashboard } from '../hooks/useAccessDashboard';
import type { ConfirmState } from '../types/access-management.types';
import {
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { Button } from '@/shared/components/ui/Button';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { Modal } from '@/shared/components/ui/Modal';
import { PasswordInput } from '@/shared/components/ui/PasswordInput';
import { AccessManagementSkeleton } from '../components/AccessManagementSkeleton';
import { AccessRoleModal } from '../components/AccessRoleModal';
import { AccessUserModal } from '../components/AccessUserModal';
import {
  activatePendingDeliveryUser,
  archiveAccessUser,
  deleteAccessRole,
  resetAccessUserPassword,
  restoreAccessUser,
  setAccessUserActive,
} from '../services/access.service';
import type { AccessRole, AccessUser, AccessUserStatus } from '../types/access.types';

type Tab = 'users' | 'roles';
type UserViewMode = 'grid' | 'table';
const labelClass = 'mb-1.5 block text-[11px] font-medium text-neutral-500';

export function AccessManagementPage() {
  const { data, loading, refreshing, error, hasLoaded, load } = useAccessDashboard();
  const [tab, setTab] = useState<Tab>('users');
  const [userViewMode, setUserViewMode] = useState<UserViewMode>('table');
  const [userQuery, setUserQuery] = useState('');
  const [roleQuery, setRoleQuery] = useState('');
  const query = tab === 'users' ? userQuery : roleQuery;
  const [statusFilter, setStatusFilter] = useState<AccessUserStatus | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [sort, setSort] = useState('name-asc');
  const [userPage, setUserPage] = useState(1);
  const pageSize = 10;
  const mutationInFlight = useRef(false);
  const [userModal, setUserModal] = useState<AccessUser | 'new' | null>(null);
  const [roleModal, setRoleModal] = useState<AccessRole | 'new' | null>(null);
  const [passwordUser, setPasswordUser] = useState<AccessUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [identityAcknowledged, setIdentityAcknowledged] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.body.classList.add('access-wallet-active');
    return () => document.body.classList.remove('access-wallet-active');
  }, []);


  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
  const users = useMemo(() => {
    const needle = normalize(userQuery);
    const filtered = data.users.filter((user) =>
      (statusFilter === 'all' || user.accessStatus === statusFilter)
      && (roleFilter === 'all' || user.roles.some((role) => role.id === roleFilter))
      && (!needle || [user.fullName, user.email ?? '', user.phone ?? '', user.accessStatus, ...user.roles.flatMap((role) => [role.name, role.code])].some((value) => normalize(value).includes(needle))));
    return filtered.sort((a,b) => {
      const byName = a.fullName.localeCompare(b.fullName, 'es', { sensitivity: 'base' });
      if (sort === 'name-desc') return -byName || a.id.localeCompare(b.id);
      if (sort === 'created-desc') return Date.parse(b.createdAt) - Date.parse(a.createdAt) || byName;
      if (sort === 'last-desc') return (Date.parse(b.lastSignInAt ?? '') || 0) - (Date.parse(a.lastSignInAt ?? '') || 0) || byName;
      return byName || a.id.localeCompare(b.id);
    });
  }, [data.users, userQuery, statusFilter, roleFilter, sort]);
  const safePage = Math.min(userPage, Math.max(1, Math.ceil(users.length / pageSize)));
  const visibleUsers = users.slice((safePage - 1) * pageSize, safePage * pageSize);
  const roles = useMemo(() => data.roles.filter((role) => !normalize(roleQuery) || [role.name, role.code, role.description ?? '', ...role.permissionCodes, ...data.permissions.filter((permission) => role.permissionCodes.includes(permission.code)).map((permission) => permission.name)].some((value) => normalize(value).includes(normalize(roleQuery)))), [data.roles, data.permissions, roleQuery]);
  const activeUsers = data.users.filter((user) => user.accessStatus === 'active').length;
  const pendingUsers = data.users.filter((user) => user.accessStatus === 'pending_activation').length;
  const deliveryUsers = data.users.filter((user) => user.roles.some((role) => role.code === 'delivery') && user.accessStatus !== 'archived').length;
  const customRoles = data.roles.filter((role) => !role.isSystem).length;

  async function executeConfirm() {
    if (!confirmState || mutationInFlight.current) return;
    mutationInFlight.current = true;
    setBusy(true);
    try {
      if (confirmState.type === 'set-active') {
        await setAccessUserActive(confirmState.user.id, confirmState.active);
        toast.success(confirmState.active ? 'Usuario activado.' : 'Usuario desactivado.');
      } else if (confirmState.type === 'archive') {
        await archiveAccessUser(confirmState.user.id);
        toast.success('Usuario archivado. Se conserva todo su historial.');
      } else if (confirmState.type === 'restore') {
        await restoreAccessUser(confirmState.user.id);
        toast.success('Usuario restaurado.');
      } else {
        await deleteAccessRole(confirmState.role.id);
        toast.success('Rol eliminado.');
      }
      setConfirmState(null);
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo completar la operación.');
    } finally {
      mutationInFlight.current = false;
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!passwordUser || mutationInFlight.current) return;
    const pendingDelivery = passwordUser.accessStatus === 'pending_activation' && passwordUser.roles.some((role) => role.code === 'delivery');
    const minLength = pendingDelivery ? 12 : 8;
    if (newPassword.length < minLength) return toast.warning(`La contraseña debe tener al menos ${minLength} caracteres.`);
    if (pendingDelivery && !identityAcknowledged) return toast.warning('Confirmá que verificaste la identidad del repartidor.');
    mutationInFlight.current = true;
    setBusy(true);
    try {
      if (pendingDelivery) {
        await activatePendingDeliveryUser(passwordUser.id, newPassword);
        toast.success('Repartidor habilitado. Ya puede ingresar sin invitación.');
        await load(true);
      } else {
        await resetAccessUserPassword(passwordUser.id, newPassword);
        toast.success('Contraseña actualizada.');
      }
      setPasswordUser(null);
      setNewPassword('');
      setIdentityAcknowledged(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo actualizar la contraseña.');
    } finally {
      mutationInFlight.current = false;
      setBusy(false);
    }
  }

  const confirmCopy = confirmState?.type === 'set-active'
    ? { title: confirmState.active ? 'Activar usuario' : 'Desactivar usuario', description: `${confirmState.user.fullName} ${confirmState.active ? 'volverá a poder acceder a los paneles habilitados por sus roles.' : 'dejará de poder operar en los paneles internos hasta que lo reactives.'}`, label: confirmState.active ? 'Activar' : 'Desactivar', tone: confirmState.active ? 'default' as const : 'danger' as const }
    : confirmState?.type === 'archive'
      ? { title: 'Archivar usuario', description: `Se desactivará a ${confirmState.user.fullName}, pero se conservarán sus roles, entregas, movimientos e historial para auditoría.`, label: 'Archivar', tone: 'danger' as const }
      : confirmState?.type === 'restore'
        ? { title: 'Restaurar usuario', description: `${confirmState.user.fullName} volverá a su estado anterior. Si todavía no verificó el email seguirá pendiente de activación.`, label: 'Restaurar', tone: 'default' as const }
        : confirmState?.type === 'delete-role'
          ? { title: 'Eliminar rol', description: `El rol ${confirmState.role.name} se eliminará definitivamente. Sólo es posible si no está asignado a ningún usuario.`, label: 'Eliminar rol', tone: 'danger' as const }
          : { title: '', description: '', label: 'Confirmar', tone: 'default' as const };

  return (
    <div className="access-wallet min-w-0 pb-8">
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-.045em] text-neutral-950 sm:text-[34px]">Equipo y permisos</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="sm" variant="secondary" className="!h-9 !rounded-[11px] !border-neutral-200 !px-3 !text-[12px] !font-medium !shadow-none" onClick={() => void load(true)} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Actualizar
          </Button>
          <Button size="sm" className="!h-9 !rounded-[11px] !px-3 !text-[12px] !font-semibold !shadow-none" onClick={() => tab === 'users' ? setUserModal('new') : setRoleModal('new')}>
            <Plus size={14} /> {tab === 'users' ? 'Nuevo usuario' : 'Nuevo rol'}
          </Button>
        </div>
      </div>

      {loading ? <AccessManagementSkeleton /> : !hasLoaded && error ? <div role="alert" className="rounded-2xl border border-neutral-200 bg-white p-6 text-center"><p className="text-sm text-neutral-700">{error}</p><Button variant="secondary" size="sm" className="mt-3" onClick={() => void load()}>Reintentar</Button></div> : (
        <>
          <AccessOverview
            totalUsers={data.users.length}
            activeUsers={activeUsers}
            pendingUsers={pendingUsers}
            deliveryUsers={deliveryUsers}
            totalRoles={data.roles.length}
            customRoles={customRoles}
          />

          <div className="mb-5 mt-8">
            <div role="tablist" aria-label="Administrar accesos" className={adminTabListClass}>
              {(['users','roles'] as const).map((id) => <button key={id} id={`access-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="access-tab-panel" tabIndex={tab === id ? 0 : -1}
                className={adminTabClass(tab === id)} onClick={() => setTab(id)}
                onKeyDown={(event) => { if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return; event.preventDefault(); const next = event.key === 'Home' ? 'users' : event.key === 'End' ? 'roles' : id === 'users' ? 'roles' : 'users'; setTab(next); document.getElementById(`access-tab-${next}`)?.focus(); }}>
                {id === 'users' ? 'Usuarios' : 'Roles y permisos'}
              </button>)}
            </div>
          </div>
          <div id="access-tab-panel" role="tabpanel" aria-labelledby={`access-tab-${tab}`}>
          {error ? <p role="alert" className="mb-3 text-[12px] text-red-700">No se pudo actualizar la información: {error}</p> : null}
          <div className="mb-4 flex max-w-[450px] items-center gap-2 rounded-[12px] border border-neutral-200/80 bg-white px-3 transition-colors duration-200 focus-within:border-central-orange/40 focus-within:ring-2 focus-within:ring-central-orange/10">
            <Search size={15} className="text-neutral-400" />
            <input aria-label={tab === 'users' ? 'Buscar usuarios' : 'Buscar roles o permisos'} value={query} onChange={(event) => { if (tab === 'users') { setUserQuery(event.target.value); setUserPage(1); } else setRoleQuery(event.target.value); }}
              placeholder={tab === 'users' ? 'Buscar usuario, email o rol…' : 'Buscar rol o permiso…'}
              className="h-9 min-w-0 flex-1 bg-transparent text-[12px] font-normal outline-none placeholder:text-neutral-400" />
          </div>

          {tab === 'users' ? (
            <div className="mb-4 grid gap-2 sm:grid-cols-3">
              <Select variant="light" aria-label="Filtrar estado" value={statusFilter} onValueChange={(value) => { setStatusFilter(value as AccessUserStatus | 'all'); setUserPage(1); }} options={[{value:'all',label:'Todos los estados'},{value:'active',label:'Activos'},{value:'pending_activation',label:'Pendientes'},{value:'inactive',label:'Inactivos'},{value:'archived',label:'Archivados'}]} />
              <Select variant="light" aria-label="Filtrar rol" value={roleFilter} onValueChange={(value) => { setRoleFilter(value); setUserPage(1); }} options={[{value:'all',label:'Todos los roles'},...data.roles.map((role) => ({value:role.id,label:role.name}))]} />
              <Select variant="light" aria-label="Orden de usuarios" value={sort} onValueChange={(value) => { setSort(value); setUserPage(1); }} options={[{value:'name-asc',label:'Nombre A–Z'},{value:'name-desc',label:'Nombre Z–A'},{value:'created-desc',label:'Más recientes'},{value:'last-desc',label:'Último ingreso'}]} />
            </div>
          ) : null}
          {tab === 'users' ? (
            <section className="min-w-0 rounded-2xl border border-neutral-200/80 bg-white p-4 sm:p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-semibold tracking-tight text-neutral-900">Cuentas de usuario</h2>
                  <p className="mt-1 text-[12px] text-neutral-500">{users.length} usuarios · invitaciones, roles y accesos.</p>
                </div>
                <div role="group" aria-label="Cambiar vista de usuarios" className="inline-grid grid-cols-2 rounded-[11px] bg-[#efeff1] p-1">
                  <button type="button" aria-pressed={userViewMode === 'grid'} onClick={() => setUserViewMode('grid')}
                    className={userViewMode === 'grid'
                      ? 'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] bg-white px-3 text-[12px] font-medium text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,.08)]'
                      : 'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium text-neutral-500 hover:text-neutral-900'}>
                    <LayoutGrid size={14} /> Cuadros
                  </button>
                  <button type="button" aria-pressed={userViewMode === 'table'} onClick={() => setUserViewMode('table')}
                    className={userViewMode === 'table'
                      ? 'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] bg-white px-3 text-[12px] font-medium text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,.08)]'
                      : 'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium text-neutral-500 hover:text-neutral-900'}>
                    <List size={14} /> Tabla
                  </button>
                </div>
              </div>

              {userViewMode === 'grid' ? (
                <div className="grid min-w-0 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                  {visibleUsers.map((user) => <UserCard key={user.id} user={user} onEdit={() => setUserModal(user)} onPassword={() => { setPasswordUser(user); setNewPassword(''); setIdentityAcknowledged(false); }} onConfirm={setConfirmState} />)}
                  {users.length === 0 ? <div className="md:col-span-2 2xl:col-span-3 rounded-[12px] border border-dashed border-neutral-200 p-10 text-center text-sm text-neutral-500">No hay usuarios que coincidan con la búsqueda.</div> : null}
                </div>
              ) : (
                <div className="min-w-0 overflow-hidden rounded-[12px] border border-neutral-100">
                  <div className="hidden grid-cols-[minmax(0,1.55fr)_minmax(0,.8fr)_minmax(0,1.05fr)_minmax(0,.9fr)_minmax(0,.9fr)_minmax(0,1.35fr)] items-center gap-3 border-b border-[#D1D5DB] bg-[#f8f8f9] px-4 py-3 text-[10px] font-medium uppercase tracking-[.08em] text-neutral-500 xl:grid">
                    <span>Usuario</span><span>Roles</span><span>Delivery</span><span>Creado</span><span>Último ingreso</span><span className="text-right">Acciones</span>
                  </div>
                  {visibleUsers.map((user, index) => <UserTableRow key={user.id} user={user} index={index} onEdit={() => setUserModal(user)} onPassword={() => { setPasswordUser(user); setNewPassword(''); setIdentityAcknowledged(false); }} onConfirm={setConfirmState} />)}
                  {users.length === 0 ? <div className="p-10 text-center text-sm text-neutral-500">No hay usuarios que coincidan con la búsqueda.</div> : null}
                </div>
              )}
              {users.length > pageSize ? <TablePagination page={safePage} pageSize={pageSize} totalItems={users.length} onPageChange={setUserPage}/> : null}
            </section>
          ) : (
            <section className="min-w-0 rounded-2xl border border-neutral-200/80 bg-white p-4 sm:p-5">
              <div className="mb-5">
                <h2 className="text-[16px] font-semibold tracking-tight text-neutral-900">Roles y permisos</h2>
                <p className="mt-1 text-[12px] text-neutral-500">Los roles del sistema protegen funciones esenciales; podés gestionar los demás sin modificar el historial.</p>
              </div>
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {roles.map((role) => <RoleCard key={role.id} role={role} onEdit={() => setRoleModal(role)} onDelete={() => setConfirmState({ type: 'delete-role', role })} />)}
                {roles.length === 0 ? <div className="md:col-span-2 2xl:col-span-3 rounded-[12px] border border-dashed border-neutral-200 p-10 text-center text-sm text-neutral-500">No hay roles que coincidan con la búsqueda.</div> : null}
              </div>
            </section>
          )}
          </div>
        </>
      )}

      {userModal ? <AccessUserModal user={userModal === 'new' ? undefined : userModal} roles={data.roles} onClose={() => setUserModal(null)} onSaved={() => void load(true)} /> : null}
      {roleModal ? <AccessRoleModal role={roleModal === 'new' ? undefined : roleModal} permissions={data.permissions} onClose={() => setRoleModal(null)} onSaved={() => void load(true)} /> : null}

      <Modal open={Boolean(passwordUser)} onClose={() => { if (!busy) { setPasswordUser(null); setNewPassword(''); setIdentityAcknowledged(false); } }} title={passwordUser?.accessStatus === 'pending_activation' ? 'Activar repartidor sin correo' : 'Cambiar contraseña'} size="sm" theme="light">
        {passwordUser?.accessStatus === 'pending_activation' ? (
          <>
            <p className="mb-3 text-[12px] leading-5 text-neutral-600">Definí una contraseña inicial para <strong>{passwordUser.fullName}</strong> ({passwordUser.email}). Podrá ingresar a Delivery sin usar el correo de invitación.</p>
            <p className="mb-4 rounded-[11px] bg-amber-50 px-3 py-2.5 text-[11px] leading-5 text-amber-800">Esto marcará su email como confirmado administrativamente, sin verificar que el destinatario controle ese correo. Solo habilitalo si verificaste personalmente su identidad.</p>
          </>
        ) : <p className="mb-4 text-sm leading-6 text-neutral-600">Definí una nueva contraseña para <strong>{passwordUser?.fullName}</strong>. El cambio se aplica inmediatamente.</p>}
        <label><span className={labelClass}>{passwordUser?.accessStatus === 'pending_activation' ? 'Contraseña inicial (mínimo 12 caracteres)' : 'Nueva contraseña'}</span><PasswordInput variant="light" minLength={passwordUser?.accessStatus === 'pending_activation' ? 12 : 8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoFocus autoComplete="new-password" /></label>
        {passwordUser?.accessStatus === 'pending_activation' ? (
          <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[11px] leading-5 text-neutral-600">
            <input type="checkbox" checked={identityAcknowledged} onChange={(event) => setIdentityAcknowledged(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-central-orange" />
            Confirmo que verifiqué la identidad del repartidor y que le entregaré la contraseña por un canal seguro.
          </label>
        ) : null}
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => { setPasswordUser(null); setNewPassword(''); setIdentityAcknowledged(false); }} disabled={busy}>Cancelar</Button><Button onClick={() => void resetPassword()} disabled={busy || (passwordUser?.accessStatus === 'pending_activation' && (newPassword.length < 12 || !identityAcknowledged))}>{busy ? 'Guardando...' : passwordUser?.accessStatus === 'pending_activation' ? 'Habilitar acceso' : 'Guardar contraseña'}</Button></div>
      </Modal>

      <ConfirmDialog open={Boolean(confirmState)} title={confirmCopy.title} description={confirmCopy.description} confirmLabel={confirmCopy.label} tone={confirmCopy.tone} theme="light" isLoading={busy} onConfirm={executeConfirm} onCancel={() => { if (!mutationInFlight.current) setConfirmState(null); }} />
    </div>
  );
}

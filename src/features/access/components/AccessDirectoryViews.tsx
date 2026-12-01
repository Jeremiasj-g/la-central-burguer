'use client';
import { ArrowDown, ArrowDownUp, ArrowUp, Archive, Bike, Edit3, KeyRound, MailCheck, RotateCcw, Shield, UserRoundCheck, UserRoundX, Users } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { formatDateTime } from '@/shared/utils/format.utils';
import type { AccessUser, AccessRole } from '../types/access.types';
import type { ConfirmState } from '../types/access-management.types';
import { userColumns, type UserSort, type UserSortKey } from '../utils/access-directory-sort';

const actionClass = '!h-9 !rounded-[11px] !px-3 !text-[12px] !font-medium !shadow-none motion-reduce:transition-none';

export function AccessEmptyState({title}: {title: string}) {
  return <div className="flex min-h-[180px] flex-col items-center justify-center gap-3 px-4 py-8 text-center"><span className="grid h-11 w-11 place-items-center rounded-[14px] bg-neutral-100 text-neutral-500"><Users size={21} strokeWidth={1.6}/></span><p className="text-[14px] font-medium text-neutral-800">{title}</p><p className="text-[12px] text-neutral-500">Probá con otros criterios de búsqueda.</p></div>;
}

function StatusBadge({ user }: { user: AccessUser }) {
  if (user.accessStatus === 'archived') return <span className="rounded-full bg-neutral-200 px-2.5 py-1 text-[11px] font-medium text-neutral-600">Archivado</span>;
  if (user.accessStatus === 'pending_activation') return <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-medium text-orange-700">Pendiente de activación</span>;
  if (user.accessStatus === 'inactive') return <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700">Inactivo</span>;
  return <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">Activo</span>;
}

export function UserCard({ user, onEdit, onPassword, onConfirm }: {
  user: AccessUser;
  onEdit: () => void;
  onPassword: () => void;
  onConfirm: (state: ConfirmState) => void;
}) {
  const pending = user.accessStatus === 'pending_activation';
  const active = user.accessStatus === 'active';

  return (
    <article className={`flex min-w-0 flex-col rounded-[20px] border bg-white p-4 sm:p-5 transition-colors duration-200 motion-reduce:transition-none ${user.accessStatus === 'archived' ? 'border-neutral-200/70' : 'border-neutral-200/70'}`}>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h3 className="break-words text-[14px] font-semibold text-neutral-900">{user.fullName}</h3><StatusBadge user={user} /></div>
          <p className="mt-1 break-all text-[12px] text-neutral-500">{user.email || 'Sin email'}</p>
          {user.phone ? <p className="mt-1 text-xs text-neutral-500">{user.phone}</p> : null}
        </div>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[11px] ${pending ? 'bg-orange-50 text-orange-600' : 'bg-neutral-100 text-neutral-600'}`}>{pending ? <MailCheck size={16} /> : <Users size={16} />}</span>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {user.roles.map((role) => <span key={role.id} className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${role.code === 'admin' ? 'border-violet-200 bg-violet-50 text-violet-700' : role.code === 'delivery' ? 'border-orange-200 bg-orange-50 text-orange-700' : 'border-neutral-200 bg-neutral-50 text-neutral-600'}`}>{role.name}</span>)}
        {user.roles.length === 0 ? <span className="text-xs text-red-500">Sin roles asignados</span> : null}
      </div>

      {pending ? (
        <div className="mt-3 border-l-2 border-orange-200 pl-3 py-1.5 text-[11px] leading-5 text-orange-800">
          <strong>Esperando verificación.</strong> El usuario todavía debe abrir el correo de invitación, verificar su email y crear su contraseña.
        </div>
      ) : null}

      {user.delivery ? (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-neutral-100 pt-3">
          <div className="flex items-center gap-2"><Bike size={15} className="text-central-orange" /><div><p className="text-xs font-semibold text-central-carbon">Repartidor · {user.delivery.vehicleType}</p><p className="mt-0.5 text-[11px] text-neutral-500">Comisión vigente {user.delivery.commissionPercent ?? 0}%</p></div></div>
          <span className={`h-2.5 w-2.5 rounded-full ${user.delivery.active ? 'bg-emerald-500' : 'bg-neutral-300'}`} />
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-neutral-200/70 pt-3 text-[11px]">
        <div><p className="text-neutral-500">{pending ? 'Invitación enviada' : 'Creado'}</p><p className="mt-1 font-medium text-neutral-700">{pending && user.confirmationSentAt ? formatDateTime(user.confirmationSentAt) : formatDateTime(user.createdAt)}</p></div>
        <div><p className="text-neutral-500">{pending ? 'Email verificado' : 'Último ingreso'}</p><p className="mt-1 font-medium text-neutral-700">{pending ? 'Pendiente' : user.lastSignInAt ? formatDateTime(user.lastSignInAt) : 'Nunca'}</p></div>
      </div>

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Button size="sm" className={actionClass} variant="secondary" onClick={onEdit}><Edit3 size={14} /> Editar</Button>
        {pending && user.roles.some((role) => role.code === 'delivery') ? <Button size="sm" className={actionClass} variant="secondary" onClick={onPassword}><KeyRound size={14} /> Activar sin correo</Button> : null}
        {!pending && user.accessStatus !== 'archived' ? <Button size="sm" className={actionClass} variant="secondary" onClick={onPassword}><KeyRound size={14} /> Clave</Button> : null}
        {!pending && user.accessStatus !== 'archived' ? <Button size="sm" className={actionClass + (active ? '' : ' !bg-[#191b20]')} variant={active ? 'secondary' : 'dark'} onClick={() => onConfirm({ type: 'set-active', user, active: !active })}>{active ? <UserRoundX size={14} /> : <UserRoundCheck size={14} />}{active ? 'Desactivar' : 'Activar'}</Button> : null}
        {user.accessStatus !== 'archived' ? <Button size="sm" variant="secondary" className={actionClass + ' !text-red-700 hover:!bg-red-50'} onClick={() => onConfirm({ type: 'archive', user })}><Archive size={14} /> Archivar</Button> : <Button size="sm" variant="dark" className={actionClass + ' !bg-[#191b20]'} onClick={() => onConfirm({ type: 'restore', user })}><RotateCcw size={14} /> Restaurar</Button>}
      </div>
    </article>
  );
}

function TableActionButton({ label, tone = 'default', children, onClick }: {
  label: string;
  tone?: 'default' | 'danger' | 'dark';
  children: React.ReactNode;
  onClick: () => void;
}) {
  const toneClass = tone === 'danger'
    ? 'border-red-200 bg-red-50 text-red-600 hover:bg-red-100'
    : tone === 'dark'
      ? 'border-central-carbon bg-central-carbon text-white hover:bg-neutral-800'
      : 'border-neutral-200 bg-white text-neutral-600 hover:border-central-orange/50 hover:text-central-orange';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-[9px] border transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-central-orange ${toneClass}`}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  );
}

function UserTableRow({ user, index, onEdit, onPassword, onConfirm }: {
  user: AccessUser;
  index: number;
  onEdit: () => void;
  onPassword: () => void;
  onConfirm: (state: ConfirmState) => void;
}) {
  const pending = user.accessStatus === 'pending_activation';
  const active = user.accessStatus === 'active';
  const createdLabel = pending ? 'Invitación enviada' : 'Creado';
  const createdValue = pending && user.confirmationSentAt ? formatDateTime(user.confirmationSentAt) : formatDateTime(user.createdAt);
  const lastLabel = pending ? 'Email verificado' : 'Último ingreso';
  const lastValue = pending ? 'Pendiente' : user.lastSignInAt ? formatDateTime(user.lastSignInAt) : 'Nunca';

  return (
    <tr className={`${index % 2 ? 'bg-[#F3F4F6]' : 'bg-white'} transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-100`}>
      <td className="min-w-0 px-4 py-3.5 align-middle">
        <div className="flex flex-wrap items-center gap-1.5"><p className="break-words text-[13px] font-semibold text-neutral-900">{user.fullName}</p><StatusBadge user={user}/></div>
        <p className="mt-1 break-all text-[11px] text-neutral-600">{user.email || 'Sin email'}</p>
        {user.phone ? <p className="mt-0.5 text-[11px] text-neutral-500">{user.phone}</p> : null}
      </td>
      <td className="px-4 py-3.5 align-middle"><div className="flex flex-wrap gap-1">{user.roles.map(role => <span key={role.id} className="rounded-full border border-neutral-200 bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-700">{role.name}</span>)}{!user.roles.length ? <span className="text-[11px] text-red-700">Sin roles</span> : null}</div></td>
      <td className="px-4 py-3.5 align-middle">{user.delivery ? <div className="flex items-center gap-2"><Bike size={15} className="shrink-0 text-neutral-500"/><div><p className="flex items-center gap-1.5 text-[12px] font-medium capitalize text-neutral-900">{user.delivery.vehicleType}<span aria-label={user.delivery.active ? 'Repartidor activo' : 'Repartidor inactivo'} className={`h-1.5 w-1.5 rounded-full ${user.delivery.active ? 'bg-emerald-600' : 'bg-neutral-400'}`}/></p><p className="text-[11px] tabular-nums text-neutral-500">Comisión {user.delivery.commissionPercent == null ? '—' : user.delivery.commissionPercent + '%'}</p></div></div> : <span className="text-neutral-400">—</span>}</td>
      <td className="px-4 py-3.5 align-middle text-[12px] tabular-nums text-neutral-700">{pending ? <span className="mb-0.5 block text-[10px] text-neutral-500">{createdLabel}</span> : null}{createdValue}</td>
      <td className="px-4 py-3.5 align-middle text-[12px] tabular-nums text-neutral-700">{pending ? <span className="mb-0.5 block text-[10px] text-neutral-500">{lastLabel}</span> : null}{lastValue}</td>
      <td className="px-4 py-3.5 align-middle"><div className="flex flex-wrap justify-end gap-1.5">
          <TableActionButton label="Editar" onClick={onEdit}><Edit3 size={14} /></TableActionButton>
          {pending && user.roles.some((role) => role.code === 'delivery') ? <TableActionButton label="Activar sin correo" onClick={onPassword}><KeyRound size={14} /></TableActionButton> : null}
          {!pending && user.accessStatus !== 'archived' ? <TableActionButton label="Cambiar clave" onClick={onPassword}><KeyRound size={14} /></TableActionButton> : null}
          {!pending && user.accessStatus !== 'archived' ? (
            <TableActionButton label={active ? 'Desactivar' : 'Activar'} tone={active ? 'default' : 'dark'} onClick={() => onConfirm({ type: 'set-active', user, active: !active })}>
              {active ? <UserRoundX size={14} /> : <UserRoundCheck size={14} />}
            </TableActionButton>
          ) : null}
          {user.accessStatus !== 'archived' ? (
            <TableActionButton label="Archivar" tone="danger" onClick={() => onConfirm({ type: 'archive', user })}><Archive size={14} /></TableActionButton>
          ) : (
            <TableActionButton label="Restaurar" tone="dark" onClick={() => onConfirm({ type: 'restore', user })}><RotateCcw size={14} /></TableActionButton>
          )}

      </div></td>
    </tr>
  );
}

export function AccessUsersTable({users, sort, onSort, onEdit, onPassword, onConfirm}: {
  users: AccessUser[]; sort: UserSort; onSort: (key: UserSortKey) => void;
  onEdit: (user: AccessUser) => void; onPassword: (user: AccessUser) => void; onConfirm: (state: ConfirmState) => void;
}) {
  return <div className="overflow-hidden rounded-[20px] border border-neutral-200/80 bg-white">
    <div className="max-w-full overflow-x-auto">
      <table className="w-full min-w-[830px] table-fixed text-left text-[12px]">
        <colgroup><col className="w-[25%]"/><col className="w-[15%]"/><col className="w-[13%]"/><col className="w-[15%]"/><col className="w-[15%]"/><col className="w-[17%]"/></colgroup>
        <thead className="border-b border-b-[#D1D5DB] bg-[#f8f8f9] text-[10px] font-medium uppercase tracking-[.06em] text-neutral-500"><tr>
          {userColumns.map(({key,label}) => <th key={key} scope="col" aria-sort={sort.key === key ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'} className="px-4 py-3.5">
            <button type="button" title={key === 'delivery' ? 'Ordenar por comisión de Delivery' : 'Ordenar por ' + label.toLowerCase()} onClick={() => onSort(key)} className={`inline-flex items-center gap-1 rounded px-0.5 py-1 text-left transition-colors duration-200 motion-reduce:transition-none hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange ${sort.key === key ? 'text-central-ember' : ''}`}>
              {label}{sort.key === key ? sort.direction === 'asc' ? <ArrowUp size={12}/> : <ArrowDown size={12}/> : <ArrowDownUp size={12} className="text-neutral-400"/>}
            </button>
          </th>)}
          <th scope="col" className="px-4 py-3.5 text-right">Acciones</th>
        </tr></thead>
        <tbody className="divide-y divide-neutral-100">{users.length ? users.map((user,index) => <UserTableRow key={user.id} user={user} index={index} onEdit={() => onEdit(user)} onPassword={() => onPassword(user)} onConfirm={onConfirm}/>) : <tr><td colSpan={6}><AccessEmptyState title="No hay usuarios que coincidan"/></td></tr>}</tbody>
      </table>
    </div>
  </div>;
}

export function RoleCard({ role, onEdit, onDelete }: { role: AccessRole; onEdit: () => void; onDelete: () => void }) {
  return (
    <article className={`flex min-w-0 flex-col rounded-[20px] border bg-white p-4 sm:p-5 transition-colors duration-200 motion-reduce:transition-none ${role.active ? 'border-neutral-200/70' : 'border-neutral-200/70'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-central-carbon">{role.name}</h3>{role.isSystem ? <span className="rounded-full bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700">Sistema</span> : null}{!role.active ? <span className="rounded-full bg-neutral-100 px-2 py-1 text-[11px] font-medium text-neutral-500">Inactivo</span> : null}</div><p className="mt-1 text-[12px] text-neutral-500">{role.code}</p></div>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-neutral-100 text-central-orange"><Shield size={16} /></span>
      </div>
      <p className="mt-3 min-h-10 text-[13px] leading-5 text-neutral-500">{role.description || 'Sin descripción.'}</p>
      <div className="mt-4 grid grid-cols-2 gap-2 border-y border-neutral-100 py-3"><div><p className="text-[11px] text-neutral-500">Usuarios</p><p className="mt-1 text-lg font-semibold text-central-carbon">{role.usersCount}</p></div><div><p className="text-[11px] text-neutral-500">Permisos</p><p className="mt-1 text-lg font-semibold text-central-carbon">{role.permissionCodes.length}</p></div></div>
      <div className="mt-auto flex flex-wrap gap-2 pt-4"><Button size="sm" className={actionClass} variant="secondary" onClick={onEdit}><Edit3 size={14} /> Editar</Button>{!role.isSystem ? <Button size="sm" variant="secondary" className="!h-9 !rounded-[11px] !text-[12px] !text-red-700 !shadow-none" disabled={role.usersCount > 0} onClick={onDelete}>Eliminar</Button> : null}</div>
    </article>
  );
}


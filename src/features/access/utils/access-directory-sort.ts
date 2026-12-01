import type { AccessUser } from '../types/access.types';

export const userColumns = [
  { key: 'name', label: 'Usuario' },
  { key: 'roles', label: 'Roles' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'created', label: 'Creado / invitado' },
  { key: 'last', label: 'Último ingreso' },
] as const;
export type UserSortKey = typeof userColumns[number]['key'];
export type UserSort = { key: UserSortKey; direction: 'asc' | 'desc' };

const collator = new Intl.Collator('es-AR', { sensitivity: 'base', numeric: true });
export function normalizeAccessSearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
}
export function compareAccessUsers(a: AccessUser, b: AccessUser, sort: UserSort): number {
  const value = (user: AccessUser): string | number | null => {
    switch (sort.key) {
      case 'name': return user.fullName;
      case 'roles': return user.roles.length ? user.roles.map(role => role.name).sort(collator.compare).join(', ') : null;
      case 'delivery': return user.delivery?.commissionPercent ?? null;
      case 'created': return Date.parse(user.accessStatus === 'pending_activation' && user.confirmationSentAt ? user.confirmationSentAt : user.createdAt);
      case 'last': return user.accessStatus === 'pending_activation' || !user.lastSignInAt ? null : Date.parse(user.lastSignInAt);
    }
  };
  const av = value(a), bv = value(b);
  const missing = (v: string | number | null) => v === null || (typeof v === 'number' && !Number.isFinite(v));
  const am = missing(av), bm = missing(bv);
  // Missing values stay last in either direction.
  if (am !== bm) return am ? 1 : -1;
  const primary = am ? 0 : typeof av === 'number' && typeof bv === 'number' ? av - bv : collator.compare(String(av), String(bv));
  return primary * (sort.direction === 'asc' ? 1 : -1) || collator.compare(a.fullName, b.fullName) || a.id.localeCompare(b.id);
}

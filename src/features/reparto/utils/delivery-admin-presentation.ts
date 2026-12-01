import { formatDateTime } from '@/shared/utils/format.utils';
import type { DeliveryAssignmentStatus, DeliveryHistoryItem } from '../types/delivery-management.types';

export const STATUS_LABELS: Record<DeliveryAssignmentStatus, string> = {
  assigned: 'Asignado',
  accepted: 'Aceptado',
  picked_up: 'Retirado',
  in_transit: 'En camino',
  rejected_by_customer: 'Rechazado por cliente',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
};

export function statusClass(status: DeliveryAssignmentStatus) {
  if (status === 'delivered') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'cancelled' || status === 'rejected_by_customer') return 'border-red-200 bg-red-50 text-red-700';
  if (status === 'in_transit' || status === 'picked_up') return 'border-blue-200 bg-blue-50 text-blue-700';
  return 'border-amber-200 bg-amber-50 text-amber-700';
}

export function optionalDate(value: string | null) {
  return value ? formatDateTime(value) : '—';
}

export function settlementLabel(status: DeliveryHistoryItem['settlementStatus']) {
  if (status === 'paid') return 'Pagada';
  if (status === 'draft') return 'En borrador';
  if (status === 'cancelled') return 'Cancelada';
  return 'Sin liquidar';
}

export function dateKey(value: string | Date, timeZone: string) {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;
    return year && month && day ? `${year}-${month}-${day}` : '';
  } catch {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}


export function normalizeDeliverySearch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
}

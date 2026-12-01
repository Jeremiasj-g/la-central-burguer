import type { DeliveryAssignmentStatus } from '../types/delivery-management.types';

export const NEXT_STATUS: Partial<Record<DeliveryAssignmentStatus, { next: DeliveryAssignmentStatus; label: string }>> = {
  assigned: { next: 'accepted', label: 'Aceptar pedido' },
  accepted: { next: 'picked_up', label: 'Confirmar retiro' },
  picked_up: { next: 'in_transit', label: 'Iniciar viaje' },
  in_transit: { next: 'delivered', label: 'Marcar entregado' },
};

export const STATUS_LABELS: Record<DeliveryAssignmentStatus, string> = {
  assigned: 'Asignado',
  accepted: 'Aceptado',
  picked_up: 'Retirado',
  in_transit: 'En camino',
  rejected_by_customer: 'Rechazado',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
};

export const STATUS_META: Record<DeliveryAssignmentStatus, { accent: string; soft: string }> = {
  assigned: { accent: '#007AFF', soft: '#EAF3FF' },
  accepted: { accent: '#5856D6', soft: '#EFEEFF' },
  picked_up: { accent: '#FF9500', soft: '#FFF4E5' },
  in_transit: { accent: '#30B0C7', soft: '#E8F8FB' },
  delivered: { accent: '#34C759', soft: '#EAF8EE' },
  rejected_by_customer: { accent: '#FF3B30', soft: '#FFF0EF' },
  cancelled: { accent: '#8E8E93', soft: '#F2F2F7' },
};

export const DELIVERY_STEPS: Array<{ status: DeliveryAssignmentStatus; label: string }> = [
  { status: 'assigned', label: 'Asignado' },
  { status: 'accepted', label: 'Aceptado' },
  { status: 'picked_up', label: 'Retirado' },
  { status: 'in_transit', label: 'En camino' },
  { status: 'delivered', label: 'Entregado' },
];


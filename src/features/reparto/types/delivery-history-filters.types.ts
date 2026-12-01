import type { DeliveryAssignmentStatus } from './delivery-management.types';

export type DeliveryHistorySortKey = 'assignedAt' | 'orderCode' | 'driverName' | 'status' | 'orderTotal' | 'commissionAmount';
export type DeliveryHistoryFilters = {
  query: string;
  status: DeliveryAssignmentStatus | '';
  sort: DeliveryHistorySortKey;
  direction: 'asc' | 'desc';
};
export const DEFAULT_HISTORY_FILTERS: DeliveryHistoryFilters = {
  query: '', status: '', sort: 'assignedAt', direction: 'desc',
};

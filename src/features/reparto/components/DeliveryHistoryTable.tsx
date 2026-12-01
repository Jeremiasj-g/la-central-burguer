'use client';
import { ArrowDown, ArrowDownUp, ArrowUp, Eye, Search } from 'lucide-react';
import Skeleton from 'react-loading-skeleton';
import { Select } from '@/shared/components/ui/Select';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import type { DeliveryHistoryItem } from '../types/delivery-management.types';
import type { DeliveryHistoryFilters, DeliveryHistorySortKey } from '../types/delivery-history-filters.types';
import { STATUS_LABELS, settlementLabel, statusClass } from '../utils/delivery-admin-presentation';

type Props = {
  rows: DeliveryHistoryItem[]; total: number; page: number; loading: boolean; error: string | null;
  filters: DeliveryHistoryFilters;
  onFilters: (filters: DeliveryHistoryFilters) => void;
  onPage: (page: number) => void;
  onDetail: (item: DeliveryHistoryItem) => void;
  onRetry: () => void;
};
const columns: { key: DeliveryHistorySortKey; label: string; numeric?: boolean }[] = [
  { key: 'assignedAt', label: 'Fecha' }, { key: 'orderCode', label: 'Pedido / Cliente' },
  { key: 'driverName', label: 'Repartidor' }, { key: 'status', label: 'Estado' },
  { key: 'orderTotal', label: 'Importe', numeric: true }, { key: 'commissionAmount', label: 'Comisión', numeric: true },
];
const statusOptions = [{ value: 'all', label: 'Todos los estados' }, ...Object.entries(STATUS_LABELS).map(([value,label]) => ({ value, label }))];

export function DeliveryHistoryTable({ rows, total, page, loading, error, filters, onFilters, onPage, onDetail, onRetry }: Props) {
  function sortBy(key: DeliveryHistorySortKey) {
    onFilters({ ...filters, sort: key, direction: filters.sort === key && filters.direction === 'asc' ? 'desc' : 'asc' });
  }
  return (
    <section className="overflow-hidden rounded-[20px] border border-neutral-200/70 bg-white shadow-soft">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-100 p-4 sm:p-5">
        <h2 className="w-full font-semibold text-central-carbon">Historial de repartos</h2>
        <label className="min-w-[170px] flex-1 sm:max-w-sm">
          <span className="mb-1.5 block text-[11px] font-medium text-neutral-500">Buscar</span>
          <span className="flex h-9 items-center gap-2 rounded-[11px] border border-neutral-200 px-3 focus-within:border-central-orange">
            <Search size={15} className="shrink-0 text-neutral-400"/>
            <input value={filters.query} onChange={(event) => onFilters({ ...filters, query: event.target.value })} maxLength={200} placeholder="Pedido, cliente o repartidor" className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
          </span>
        </label>
        <div className="w-full sm:w-48">
          <span className="mb-1.5 block text-[11px] font-medium text-neutral-500">Estado</span>
          <Select variant="light" value={filters.status || 'all'} options={statusOptions} className="!h-9 !rounded-[11px] !text-xs" aria-label="Filtrar estado del reparto" onValueChange={(value) => onFilters({ ...filters, status: (value === 'all' ? '' : value) as DeliveryHistoryFilters['status'] })} />
        </div>
        <span className="text-xs tabular-nums text-neutral-500" aria-live="polite">{loading ? 'Consultando…' : `${total} asignaciones`}</span>
      </div>
      <div className="min-h-[360px] max-w-full overflow-x-auto" style={{ minHeight: 'min(680px, 65vh)' }} aria-busy={loading}>
        <table className="w-full min-w-[780px] text-left text-[12px]">
          <thead className="border-b border-b-[#D1D5DB] bg-[#f8f8f9] text-[10px] font-medium uppercase tracking-[.06em] text-neutral-500">
            <tr>
              {columns.map(({ key, label, numeric }) => (
                <th key={key} scope="col" aria-sort={filters.sort === key ? filters.direction === 'asc' ? 'ascending' : 'descending' : 'none'} className={`whitespace-nowrap px-4 py-3.5 ${numeric ? 'text-right' : ''}`}>
                  <button type="button" onClick={() => sortBy(key)} className={`inline-flex items-center gap-1 rounded px-0.5 py-1 transition-colors duration-200 motion-reduce:transition-none hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange ${filters.sort === key ? 'text-central-orange' : ''}`}>
                    {label}{filters.sort === key ? filters.direction === 'asc' ? <ArrowUp size={12}/> : <ArrowDown size={12}/> : <ArrowDownUp size={12} className="text-neutral-400"/>}
                  </button>
                </th>
              ))}
              <th scope="col" className="px-4 py-3.5 text-right">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {loading ? Array.from({ length: 10 }, (_, index) => (
              <tr key={index} className={index % 2 ? 'bg-[#F3F4F6]' : 'bg-white'}>
                {columns.map(({key}) => <td key={key} className="px-4 py-4"><Skeleton height={key === 'orderCode' || key === 'driverName' ? 29 : 16} /></td>)}
                <td className="px-4 py-4 text-right"><Skeleton width={76} height={28}/></td>
              </tr>
            )) : error ? (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-red-600"><p role="alert">{error}</p><button type="button" onClick={onRetry} className="mt-2 font-medium text-central-orange underline">Reintentar</button></td></tr>
            ) : rows.length ? rows.map((item, index) => (
                      <tr key={item.id} className={`${index % 2 ? 'bg-[#F3F4F6]' : 'bg-white'} transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-100`}>
                        <td className="whitespace-nowrap px-5 py-4 text-neutral-500">{formatDateTime(item.assignedAt)}</td>
                        <td className="px-4 py-4">
                          <p className="font-semibold text-neutral-900">{item.orderCode}</p>
                          <p className="mt-0.5 max-w-[230px] truncate text-[11px] text-neutral-500" title={item.customerName}>{item.customerName}</p>
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-medium text-neutral-900">{item.driverName}</p>
                          <p className="mt-0.5 text-[11px] capitalize text-neutral-400">{item.vehicleType}</p>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusClass(item.status)}`}>
                            {STATUS_LABELS[item.status]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right font-semibold tabular-nums text-neutral-900">{formatCurrency(item.orderTotal)}</td>
                        <td className="px-4 py-4 text-right">
                          <p className="whitespace-nowrap font-semibold tabular-nums text-emerald-700">{formatCurrency(item.commissionAmount)}</p>
                          <p className="mt-0.5 text-[11px] text-neutral-400">{settlementLabel(item.settlementStatus)}</p>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => onDetail(item)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-600 transition duration-200 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-central-orange"
                          >
                            <Eye size={13} /> Ver detalle
                          </button>
                        </td>
                      </tr>

            )) : (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">{filters.query || filters.status ? 'No hay asignaciones que coincidan con los filtros.' : 'Todavía no hay asignaciones registradas.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePagination page={page} pageSize={10} totalItems={total} onPageChange={(next) => { if (!loading && !error) onPage(next); }}/>
    </section>
  );
}

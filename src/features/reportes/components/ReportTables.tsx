'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BadgePercent, Layers3, List } from 'lucide-react';
import Skeleton from 'react-loading-skeleton';
import { Select } from '@/shared/components/ui/Select';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import type { ReportDataset, ReportGroupBy, ReportGroupRow, ReportOrder } from '../types/reporte.types';
import { PromotionReport } from './PromotionReport';
import { summarizePromotionSales } from '../utils/report-promotions.utils';
import {
  formatCurrency,
  formatNumber,
  formatOrderSource,
  formatReportDateTime,
  REPORT_GROUP_LABELS,
} from '../utils/reportes.utils';

interface ReportTablesProps {
  groups: ReportGroupRow[];
  dataset: ReportDataset;
  groupBy: ReportGroupBy;
  onGroupByChange: (groupBy: ReportGroupBy) => void;
  detailOrders: ReportOrder[];
  detailTotal: number;
  detailPage: number;
  detailLoading: boolean;
  onDetailPageChange: (page: number) => void;
}

const VIEW_TRANSITION_MS = 220;
const ROWS_PER_PAGE = 10;

function ReportTableSkeleton({ view }: { view: 'consolidated' | 'detail' }) {
  const columnCount = view === 'consolidated' ? 7 : 10;
  const minWidth = view === 'consolidated' ? 'min-w-[940px]' : 'min-w-[1240px]';

  return (
    <div role="status" aria-live="polite" className={minWidth}>
      <span className="sr-only">Actualizando información del reporte…</span>
      <div className="grid gap-6 border-b border-neutral-100 bg-neutral-50 px-5 py-3" style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}>
        {Array.from({ length: columnCount }, (_, index) => (
          <Skeleton key={`header-${index}`} height={10} width={index === 0 ? '72%' : '58%'} duration={0.65} />
        ))}
      </div>
      <div className="divide-y divide-neutral-100 px-5">
        {Array.from({ length: ROWS_PER_PAGE }, (_, rowIndex) => (
          <div key={`row-${rowIndex}`} className="grid items-center gap-6 py-3.5" style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}>
            {Array.from({ length: columnCount }, (_, columnIndex) => (
              <Skeleton key={`cell-${rowIndex}-${columnIndex}`} height={12} width={columnIndex === 0 ? '82%' : `${54 + ((rowIndex + columnIndex) % 4) * 9}%`} duration={0.65} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportTables({
  groups,
  dataset,
  groupBy,
  onGroupByChange,
  detailOrders,
  detailTotal,
  detailPage,
  detailLoading,
  onDetailPageChange,
}: ReportTablesProps) {
  const [view, setView] = useState<'consolidated' | 'promotions' | 'detail'>('consolidated');
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [consolidatedPage, setConsolidatedPage] = useState(1);
  const [sortKey, setSortKey] = useState<'label' | 'orders' | 'cancelledOrders' | 'units' | 'revenue' | 'averageTicket' | 'share' | null>(null);
  const [sortDescending, setSortDescending] = useState(true);
  const sortedGroups = useMemo(() => {
    if (!sortKey) return groups;
    return [...groups].sort((left, right) => {
      const result = sortKey === 'label'
        ? left.label.localeCompare(right.label, 'es-AR', { numeric: true })
        : left[sortKey] - right[sortKey];
      return (sortDescending ? -result : result) || left.label.localeCompare(right.label, 'es-AR');
    });
  }, [groups, sortKey, sortDescending]);
  const toggleSort = (key: NonNullable<typeof sortKey>) => {
    if (key === sortKey) setSortDescending(value => !value);
    else { setSortKey(key); setSortDescending(key !== 'label'); }
    setConsolidatedPage(1);
  };
  const sortableHeader = (label: string, key: NonNullable<typeof sortKey>, align: 'left' | 'right' = 'right') => (
    <th scope="col" aria-sort={sortKey === key ? (sortDescending ? 'descending' : 'ascending') : 'none'}
      className={align === 'left' ? 'px-5 py-3 text-left' : 'px-4 py-3 text-right'}>
      <button type="button" onClick={() => toggleSort(key)}
        className={'inline-flex items-center gap-1.5 font-semibold hover:text-central-orange focus-visible:outline-2 focus-visible:outline-central-orange ' + (align === 'right' ? 'justify-end' : '')}>
        {label}<span aria-hidden="true" className="text-[10px]">{sortKey === key ? (sortDescending ? '↓' : '↑') : '↕'}</span>
      </button>
    </th>
  );
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const groupOptions = (Object.entries(REPORT_GROUP_LABELS) as [ReportGroupBy, string][]).map(([value, label]) => ({ value, label: `Agrupar por ${label.toLocaleLowerCase('es-AR')}` }));

  const offers = useMemo(() => summarizePromotionSales(dataset, 'campaign'), [dataset]);
  const campaignOffers = useMemo(() => summarizePromotionSales(dataset, 'campaign', 'campaign'), [dataset]);

  const paginatedGroups = useMemo(() => {
    const start = (consolidatedPage - 1) * ROWS_PER_PAGE;
    return sortedGroups.slice(start, start + ROWS_PER_PAGE);
  }, [sortedGroups, consolidatedPage]);

  useEffect(() => () => {
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
  }, []);

  useEffect(() => {
    setConsolidatedPage(1);
  }, [groups, groupBy]);

  function beginContentTransition(update: () => void) {
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    setIsTransitioning(true);
    update();
    transitionTimerRef.current = setTimeout(() => {
      setIsTransitioning(false);
      transitionTimerRef.current = null;
    }, VIEW_TRANSITION_MS);
  }

  function handleViewChange(nextView: 'consolidated' | 'promotions' | 'detail') {
    if (nextView === view) return;
    beginContentTransition(() => setView(nextView));
  }

  function handleGroupChange(nextGroup: ReportGroupBy) {
    if (nextGroup === groupBy) return;
    beginContentTransition(() => onGroupByChange(nextGroup));
  }

  const pagination = view === 'consolidated'
    ? { page: consolidatedPage, totalItems: groups.length, onPageChange: setConsolidatedPage }
    : { page: detailPage, totalItems: detailTotal, onPageChange: onDetailPageChange };

  return (
    <section className="min-w-0 overflow-hidden rounded-[20px] border border-neutral-200/70 bg-white shadow-soft">
      <div className="flex min-w-0 flex-col gap-3 border-b border-neutral-100 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h3 className="break-words text-[15px] font-semibold tracking-tight text-neutral-900">Explorar movimientos</h3>
          <p className="mt-1 break-words text-[11px] leading-5 text-neutral-500">Agrupados o individuales · 10 registros por página</p>
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
          <div className="grid w-full grid-cols-3 rounded-[11px] bg-[#efeff1] p-1 sm:inline-flex sm:w-auto sm:flex-none">
            <button type="button" aria-pressed={view === 'consolidated'} onClick={() => handleViewChange('consolidated')} className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] px-3.5 py-2 text-[12px] font-semibold transition-colors ${view === 'consolidated' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-900'}`}>
              <Layers3 size={14} className="shrink-0" /> <span>Consolidado</span>
            </button>
            <button type="button" aria-pressed={view === 'promotions'} onClick={() => handleViewChange('promotions')} className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] px-3.5 py-2 text-[12px] font-semibold transition-colors ${view === 'promotions' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-900'}`}>
              <BadgePercent size={14} className="shrink-0" /> <span>Ofertas</span>
            </button>
            <button type="button" aria-pressed={view === 'detail'} onClick={() => handleViewChange('detail')} className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[9px] px-3.5 py-2 text-[12px] font-semibold transition-colors ${view === 'detail' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-900'}`}>
              <List size={14} className="shrink-0" /> <span>Detalle</span>
            </button>
          </div>

          {view === 'consolidated' ? (
            <div className="w-full sm:w-48 sm:flex-none">
              <Select aria-label="Agrupar reporte" variant="light" value={groupBy} options={groupOptions} onValueChange={(nextGroup) => handleGroupChange(nextGroup as ReportGroupBy)} className="!h-9 !rounded-[10px] !border-neutral-200 !bg-[#f8f8f9] !text-[12px] !font-medium !shadow-none" />
            </div>
          ) : null}
        </div>
      </div>

      {view === 'consolidated' ? (
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3 border-b border-neutral-100 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] text-neutral-500">Facturación total en ofertas</p>
            <p className="mt-1 text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-neutral-900">
              {formatCurrency(offers.revenue)}
            </p>
            <p className="mt-0.5 text-[10px] text-neutral-400">Precio cobrado en cada venta · sin envíos ni cancelaciones</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-neutral-500">De campañas de descuento</p>
            <p className="mt-1 text-[19px] font-semibold tabular-nums text-[#b97625]">{formatCurrency(campaignOffers.revenue)}</p>
          </div>
          <button type="button" onClick={() => handleViewChange('promotions')}
            className="ml-auto text-[12px] font-semibold text-neutral-600 underline decoration-neutral-300 underline-offset-4 transition hover:text-neutral-900">
            Ver desglose de ofertas
          </button>
        </div>
      ) : null}
      <div className="min-h-[30rem] max-w-full overflow-x-auto overscroll-x-contain sm:min-h-[34rem] xl:min-h-[38rem]">
        {view === 'promotions' ? (
          <PromotionReport dataset={dataset} />
        ) : isTransitioning || (view === 'detail' && detailLoading) ? (
          <ReportTableSkeleton view={view} />
        ) : (
          <div className="report-table-enter">
            {view === 'consolidated' ? (
              <table className="w-full min-w-[940px] text-left text-sm">
                <thead className="bg-neutral-50 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  <tr>
                    {sortableHeader(REPORT_GROUP_LABELS[groupBy], 'label', 'left')}
                    {sortableHeader('Pedidos', 'orders')}
                    {sortableHeader('Cancelados', 'cancelledOrders')}
                    {sortableHeader('Unidades', 'units')}
                    {sortableHeader('Facturación', 'revenue')}
                    {sortableHeader('Ticket medio', 'averageTicket')}
                    {sortableHeader('Participación', 'share')}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {paginatedGroups.map((row) => (
                    <tr key={row.key} className="transition hover:bg-neutral-50/70">
                      <td className="px-5 py-3.5 font-semibold text-central-carbon">{row.label}</td>
                      <td className="px-4 py-3.5 text-right text-neutral-600">{formatNumber(row.orders)}</td>
                      <td className="px-4 py-3.5 text-right text-neutral-600">{formatNumber(row.cancelledOrders)}</td>
                      <td className="px-4 py-3.5 text-right text-neutral-600">{formatNumber(row.units)}</td>
                      <td className="px-4 py-3.5 text-right font-semibold text-central-carbon">{formatCurrency(row.revenue)}</td>
                      <td className="px-4 py-3.5 text-right text-neutral-600">{formatCurrency(row.averageTicket)}</td>
                      <td className="px-5 py-3.5 text-right font-semibold text-central-orange">{(row.share * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full min-w-[1240px] text-left text-sm">
                <thead className="bg-neutral-50 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  <tr>
                    <th className="px-5 py-3">Fecha</th>
                    <th className="px-4 py-3">Pedido</th>
                    <th className="px-4 py-3">Origen</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Entrega</th>
                    <th className="px-4 py-3">Pago</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Subtotal</th>
                    <th className="px-4 py-3 text-right">Delivery</th>
                    <th className="px-5 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {detailOrders.map((order) => (
                    <tr key={order.id} className="transition hover:bg-neutral-50/70">
                      <td className="whitespace-nowrap px-5 py-3.5 text-neutral-600">{formatReportDateTime(order.createdAt)}</td>
                      <td className="px-4 py-3.5 font-semibold text-central-orange">{order.orderCode}</td>
                      <td className="px-4 py-3.5"><span className={`rounded-sm px-2 py-1 text-xs font-semibold ${order.source === 'admin' ? 'bg-red-50 text-red-700' : order.source === 'import' ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700'}`}>{formatOrderSource(order.source)}</span></td>
                      <td className="px-4 py-3.5"><p className="font-semibold text-central-carbon">{order.customerName}</p><p className="text-xs text-neutral-500">{order.customerPhone}</p></td>
                      <td className="px-4 py-3.5 text-neutral-600">{order.deliveryMethod === 'delivery' ? 'Delivery' : 'Retiro local'}</td>
                      <td className="px-4 py-3.5 text-neutral-600">{order.paymentMethod === 'pedidosya' ? 'PedidosYa' : order.paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'}</td>
                      <td className="px-4 py-3.5"><span className={`rounded-sm px-2 py-1 text-xs font-semibold ${order.status === 'cancelado' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{order.status}</span></td>
                      <td className="px-4 py-3.5 text-right text-neutral-600">{formatCurrency(order.subtotal)}</td>
                      <td className="px-4 py-3.5 text-right text-neutral-600">{formatCurrency(order.deliveryCost)}</td>
                      <td className="px-5 py-3.5 text-right font-semibold text-central-carbon">{formatCurrency(order.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {view === 'consolidated' && !groups.length ? <div className="border-t border-neutral-100 px-5 py-10 text-center text-sm text-neutral-500">No hay datos para el período y filtros seleccionados.</div> : null}
            {view === 'detail' && !detailOrders.length ? <div className="border-t border-neutral-100 px-5 py-10 text-center text-sm text-neutral-500">No hay datos para el período y filtros seleccionados.</div> : null}
          </div>
        )}
      </div>

      {view !== 'promotions' && !isTransitioning && !(view === 'detail' && detailLoading) ? (
        <TablePagination
          page={pagination.page}
          pageSize={ROWS_PER_PAGE}
          totalItems={pagination.totalItems}
          onPageChange={pagination.onPageChange}
        />
      ) : null}
    </section>
  );
}

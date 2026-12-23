'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowDownUp, BadgePercent, Layers3, List } from 'lucide-react';
import Skeleton from 'react-loading-skeleton';
import { adminTabClass, adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { Select } from '@/shared/components/ui/Select';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import type { ReportDataset, ReportFilters, ReportGroupBy, ReportGroupRow, ReportOrder, ReportDetailSort, ReportDetailColumn, ReportTableView } from '../types/reporte.types';
import { ReportSortableHeader, compareReportValues } from './ReportSortableHeader';
import { PromotionReport } from './PromotionReport';
import { REPORT_TABLE_REGION_CLASS, REPORT_TABLE_SURFACE_CLASS, REPORT_TABLE_HEADER_CLASS, REPORT_TABLE_ROW_CLASS } from './report-table-layout';
import {
  reportPaymentLabel,
  reportDeliveryLabel,
  formatCurrency,
  formatNumber,
  formatOrderSource,
  formatReportDateTime,
  REPORT_GROUP_LABELS,
} from '../utils/reportes.utils';

interface ReportTablesProps {
  view:ReportTableView;
  onViewChange:(view:ReportTableView)=>void;
  detailSort:ReportDetailSort;
  onDetailSort:(column:ReportDetailColumn)=>void;
  detailError:string|null;
  onRetryDetail:()=>void;
  groups: ReportGroupRow[];
  dataset: ReportDataset;
  filters: ReportFilters;
  groupBy: ReportGroupBy;
  onGroupByChange: (groupBy: ReportGroupBy) => void;
  detailOrders: ReportOrder[];
  detailTotal: number;
  detailPage: number;
  detailLoading: boolean;
  isLoading?: boolean;
  onDetailPageChange: (page: number) => void;
}

const ROWS_PER_PAGE = 10;

function ReportTableSkeleton({ view, source }: { view: 'consolidated' | 'detail'; source?: boolean }) {
  const columnCount = view === 'consolidated' ? (source?8:7) : 10;
  const minWidth = view === 'consolidated' ? 'min-w-[940px]' : 'min-w-[1240px]';

  return (
    <div role="status" aria-live="polite" className={minWidth}>
      <span className="sr-only">Actualizando información del reporte…</span>
      <div className="grid gap-6 border-b border-b-[#D1D5DB] bg-neutral-50 px-5 py-3" style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}>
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
  view,onViewChange,detailSort,onDetailSort,detailError,onRetryDetail,
  groups,
  dataset,
  filters,
  groupBy,
  onGroupByChange,
  detailOrders,
  detailTotal,
  detailPage,
  detailLoading,
  isLoading=false,
  onDetailPageChange,
}: ReportTablesProps) {
  const [consolidatedPage, setConsolidatedPage] = useState(1);
  const [sortKey, setSortKey] = useState<'label' | 'orders' | 'cancelledOrders' | 'units' | 'revenue' | 'averageTicket' | 'share' | 'netRevenue' | null>(null);
  const [sortDescending, setSortDescending] = useState(true);
  const sortedGroups = useMemo(() => {
    if (!sortKey) return groups;
    return [...groups].sort((left, right) => {
      const result = sortKey === 'label'
        ? (['day','week','month'].includes(groupBy)?left.key.localeCompare(right.key):left.label.localeCompare(right.label, 'es-AR', { numeric: true }))
        : compareReportValues(left[sortKey]??null,right[sortKey]??null,sortDescending);
      return (sortKey==='label' && sortDescending ? -result : result) || left.label.localeCompare(right.label, 'es-AR');
    });
  }, [groups, sortKey, sortDescending,groupBy]);
  const toggleSort = (key: NonNullable<typeof sortKey>) => {
    if (key === sortKey) setSortDescending(value => !value);
    else { setSortKey(key); setSortDescending(key !== 'label'); }
    setConsolidatedPage(1);
  };
  const sortableHeader = (label: string, key: NonNullable<typeof sortKey>, align: 'left' | 'right' = 'right') => (
    <th scope="col" aria-sort={sortKey === key ? (sortDescending ? 'descending' : 'ascending') : 'none'}
      className={align === 'left' ? 'border-b border-b-[#D1D5DB] px-4 py-3 text-left' : 'border-b border-b-[#D1D5DB] px-4 py-3 text-right'}>
      <button type="button" onClick={() => toggleSort(key)}
        className={'inline-flex items-center gap-1.5 font-semibold hover:text-central-orange focus-visible:outline-2 focus-visible:outline-central-orange ' + (align === 'right' ? 'justify-end' : '')}>
        {label}{sortKey===key?(sortDescending?<ArrowDown size={12}/>:<ArrowUp size={12}/>):<ArrowDownUp size={12} className="text-neutral-400"/>}
      </button>
    </th>
  );
  const groupOptions = (Object.entries(REPORT_GROUP_LABELS) as [ReportGroupBy, string][]).map(([value, label]) => ({ value, label: `Agrupar por ${label.toLocaleLowerCase('es-AR')}` }));

  const paginatedGroups = useMemo(() => {
    const start = (consolidatedPage - 1) * ROWS_PER_PAGE;
    return sortedGroups.slice(start, start + ROWS_PER_PAGE);
  }, [sortedGroups, consolidatedPage]);

  useEffect(() => {
    setConsolidatedPage(1);
  }, [groups, groupBy]);

  function handleViewChange(nextView: 'consolidated' | 'promotions' | 'detail') {
    if (nextView === view) return;
    onViewChange(nextView);
  }

  function handleGroupChange(nextGroup: ReportGroupBy) {
    if (nextGroup === groupBy) return;
    if (sortKey === 'netRevenue' && nextGroup !== 'source') setSortKey(null);
    onGroupByChange(nextGroup);
  }

  const pagination = view === 'consolidated'
    ? { page: consolidatedPage, totalItems: groups.length, onPageChange: setConsolidatedPage }
    : { page: detailPage, totalItems: detailTotal, onPageChange: onDetailPageChange };

  return (
    <section className="min-w-0">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-[20px] font-semibold tracking-[-.035em] text-neutral-950">Explorar movimientos</h3>
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className={adminTabListClass+' flex-1'}>
            <button type="button" aria-pressed={view === 'consolidated'} onClick={() => handleViewChange('consolidated')} className={adminTabClass(view==='consolidated')+' inline-flex items-center gap-2'}>
              <Layers3 size={14} className="shrink-0" /> <span>Consolidado</span>
            </button>
            <button type="button" aria-pressed={view === 'promotions'} onClick={() => handleViewChange('promotions')} className={adminTabClass(view==='promotions')+' inline-flex items-center gap-2'}>
              <BadgePercent size={14} className="shrink-0" /> <span>Ofertas</span>
            </button>
            <button type="button" aria-pressed={view === 'detail'} onClick={() => handleViewChange('detail')} className={adminTabClass(view==='detail')+' inline-flex items-center gap-2'}>
              <List size={14} className="shrink-0" /> <span>Detalle</span>
            </button>
          </div>

          <div className={'w-full pb-2 sm:w-48 sm:flex-none '+(view==='consolidated'?'':'invisible')} inert={view!=='consolidated'} aria-hidden={view!=='consolidated'}>
              <Select aria-label="Agrupar reporte" variant="light" value={groupBy} options={groupOptions} onValueChange={(nextGroup) => handleGroupChange(nextGroup as ReportGroupBy)} className="!h-9 !rounded-[10px] !border-neutral-200 !bg-[#f8f8f9] !text-[12px] !font-medium !shadow-none" />
          </div>
        </div>
      </div>

      <div hidden={view==='promotions'}>
      {dataset.pedidosYaFinance?.orders ? <p className="mt-3 text-xs text-neutral-500">{view==='detail'?'El detalle de los pedidos externos se consulta en PedidosYa.':groupBy==='product'||groupBy==='category'?'Clasificación por catálogo interno únicamente.':groupBy==='payment'||groupBy==='delivery'?'Pago y entrega corresponden únicamente a pedidos internos.':'PedidosYa: facturación de entregados, sin cantidades de catálogo. La participación se calcula sobre facturación bruta.'} {view==='detail'&&<a href="/admin/pedidosya" className="font-medium text-central-orange underline">Ver PedidosYa</a>}</p>:null}
      <div className={REPORT_TABLE_REGION_CLASS+' '+REPORT_TABLE_SURFACE_CLASS+' mt-4'} aria-busy={isLoading || (view==='detail' && detailLoading)}>
        {view==='detail'&&detailError?<div role="alert" className="px-5 py-8 text-sm text-neutral-600">No se pudo cargar el detalle. {detailError} <button type="button" onClick={onRetryDetail} className="font-medium text-central-orange underline">Reintentar</button></div>:view === 'promotions' ? null : isLoading || (view === 'detail' && detailLoading) ? (
          <ReportTableSkeleton view={view} source={groupBy==='source'} />
        ) : (
          <div>
            {view === 'consolidated' ? (
              <table className="w-full min-w-[940px] text-left text-sm">
                <thead className={REPORT_TABLE_HEADER_CLASS}>
                  <tr>
                    {sortableHeader(REPORT_GROUP_LABELS[groupBy], 'label', 'left')}
                    {sortableHeader('Pedidos', 'orders')}
                    {sortableHeader('Cancelados', 'cancelledOrders')}
                    {sortableHeader('Unidades', 'units')}
                    {sortableHeader('Facturación bruta', 'revenue')}
                    {groupBy==='source'&&sortableHeader('Ingreso neto', 'netRevenue')}
                    {sortableHeader('Ticket medio', 'averageTicket')}
                    {sortableHeader('Participación', 'share')}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {paginatedGroups.map((row) => (
                    <tr key={row.key} className={REPORT_TABLE_ROW_CLASS}>
                      <td className="px-5 py-3.5 font-semibold text-central-carbon">{row.label}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatNumber(row.orders)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatNumber(row.cancelledOrders)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{row.units===null?'—':formatNumber(row.units)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-central-carbon">{row.revenue===null?'—':formatCurrency(row.revenue)}</td>
                      {groupBy==='source'&&<td className="px-4 py-3.5 text-right font-medium tabular-nums text-central-carbon">{row.netRevenue==null?'—':row.netRevenue.toLocaleString('es-AR',{style:'currency',currency:'ARS',minimumFractionDigits:2,maximumFractionDigits:2})}</td>}
                      <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{row.averageTicket===null?'—':formatCurrency(row.averageTicket)}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums font-medium text-neutral-700">{row.share===null?'—':(row.share * 100).toFixed(1)+'%'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full min-w-[1240px] text-left text-sm">
                <thead className={REPORT_TABLE_HEADER_CLASS}>
                  <tr>
                    <ReportSortableHeader label="Fecha" column="created_at" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)} align="left"/>
                    <ReportSortableHeader label="Pedido" column="order_code" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)} align="left"/>
                    <ReportSortableHeader label="Origen" column="source" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)} align="left"/>
                    <ReportSortableHeader label="Cliente" column="customer_name" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)} align="left"/>
                    <ReportSortableHeader label="Entrega" column="delivery_method" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)} align="left"/>
                    <ReportSortableHeader label="Pago" column="payment_method" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)} align="left"/>
                    <ReportSortableHeader label="Estado" column="status" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)} align="left"/>
                    <ReportSortableHeader label="Subtotal" column="subtotal" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)}/>
                    <ReportSortableHeader label="Delivery" column="delivery_cost" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)}/>
                    <ReportSortableHeader label="Total" column="total" sort={{key:detailSort.column,descending:detailSort.descending}} onSort={key=>onDetailSort(key as ReportDetailColumn)}/>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {detailOrders.map((order) => (
                    <tr key={order.id} className={REPORT_TABLE_ROW_CLASS}>
                      <td className="whitespace-nowrap px-5 py-3.5 text-neutral-600">{formatReportDateTime(order.createdAt)}</td>
                      <td className="px-4 py-3.5 font-semibold text-central-orange">{order.orderCode}</td>
                      <td className="px-4 py-3.5"><span className={`rounded-sm px-2 py-1 text-xs font-semibold ${order.source === 'admin' ? 'bg-red-50 text-red-700' : order.source === 'import' ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700'}`}>{formatOrderSource(order.source)}</span></td>
                      <td className="px-4 py-3.5"><p className="font-semibold text-central-carbon">{order.customerName}</p><p className="text-xs text-neutral-500">{order.customerPhone}</p></td>
                      <td className="px-4 py-3.5 text-neutral-600">{reportDeliveryLabel(order)}</td>
                      <td className="px-4 py-3.5 text-neutral-600">{reportPaymentLabel(order.paymentPreference)}</td>
                      <td className="px-4 py-3.5"><span className={`rounded-sm px-2 py-1 text-xs font-semibold ${order.status === 'cancelado' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{order.status}</span></td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatCurrency(order.subtotal)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatCurrency(order.deliveryCost)}</td>
                      <td className="px-5 py-3.5 text-right tabular-nums font-semibold text-central-carbon">{formatCurrency(order.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {view === 'consolidated' && !groups.length ? <div className="border-t border-neutral-100 px-5 py-10 text-center text-sm text-neutral-500">No hay datos para el período y filtros seleccionados.</div> : null}
            {view === 'detail' && !detailError && !detailOrders.length ? <div className="border-t border-neutral-100 px-5 py-10 text-center text-sm text-neutral-500">No hay datos para el período y filtros seleccionados.</div> : null}
          </div>
        )}
      </div>

      <div inert={isLoading || (view==='detail' && (detailLoading||Boolean(detailError)))} aria-busy={isLoading || (view==='detail' && detailLoading)}>
        <TablePagination
          page={pagination.page}
          pageSize={ROWS_PER_PAGE}
          totalItems={pagination.totalItems}
          onPageChange={pagination.onPageChange}
        />
      </div>
      </div>
      <div hidden={view!=='promotions'}>
        <PromotionReport dataset={dataset} filters={filters} isLoading={isLoading}/>
      </div>
    </section>
  );
}

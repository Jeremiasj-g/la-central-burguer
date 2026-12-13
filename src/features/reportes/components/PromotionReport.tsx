'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminTabClass, adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { ReportSortableHeader, compareReportValues, nextReportSort, type ReportSort } from './ReportSortableHeader';
import { Select } from '@/shared/components/ui/Select';
import Skeleton from 'react-loading-skeleton';
import { REPORT_TABLE_REGION_CLASS, REPORT_TABLE_SURFACE_CLASS, REPORT_TABLE_HEADER_CLASS, REPORT_TABLE_ROW_CLASS } from './report-table-layout';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { useCategoryDiscounts } from '@/features/promociones/hooks/useCategoryDiscounts';
import type { ReportDataset, ReportFilters } from '../types/reporte.types';
import { formatCurrency, formatNumber, formatReportDateTime } from '../utils/reportes.utils';
import { findCampaignsWithoutSales, summarizePromotionSales, type PromotionGroupMode, type PromotionScope } from '../utils/report-promotions.utils';

const PAGE_SIZE = 10;

export function PromotionReport({ dataset, filters, isLoading=false }: { dataset: ReportDataset; filters: ReportFilters; isLoading?:boolean }) {
  const { campaigns, loading: campaignsLoading, error: campaignsError, refresh: refreshCampaigns } = useCategoryDiscounts();
  const withoutSales = useMemo(() => findCampaignsWithoutSales(campaigns, dataset, filters), [campaigns, dataset, filters]);
  const [groupBy, setGroupBy] = useState<PromotionGroupMode>('campaign');
  const [scope, setScope] = useState<PromotionScope>('all');
  const [detailView, setDetailView] = useState(false);
  const [page, setPage] = useState(1);
  const [groupSort,setGroupSort]=useState<ReportSort>({key:'revenue',descending:true});
  const [lineSort,setLineSort]=useState<ReportSort>({key:'date',descending:true});
  const sortGroup=(key:string)=>{setGroupSort(s=>nextReportSort(s,key,key!=='label'));setPage(1);};
  const sortLine=(key:string)=>{setLineSort(s=>nextReportSort(s,key,!['order','product','campaign'].includes(key)));setPage(1);};
  const allSales = useMemo(() => summarizePromotionSales(dataset, 'campaign'), [dataset]);
  const categoryCampaigns = useMemo(() => summarizePromotionSales(dataset, 'campaign', 'campaign'), [dataset]);
  const otherPromotions = useMemo(() => summarizePromotionSales(dataset, 'campaign', 'other'), [dataset]);
  const summary = useMemo(() => summarizePromotionSales(dataset, groupBy, scope), [dataset, groupBy, scope]);
  const soldLines = useMemo(() => {
    const ordersById = new Map(dataset.orders.filter(order => order.status !== 'cancelado').map(order => [order.id, order]));
    return dataset.items.flatMap(item => {
      const order = ordersById.get(item.orderId);
      if (!order || (!item.isPromotion && !item.discountCampaignId)) return [];
      if (scope === 'campaign' && !item.discountCampaignId) return [];
      if (scope === 'other' && item.discountCampaignId) return [];
      return [{ item, order }];
    }).sort((a, b) => b.order.createdAt.localeCompare(a.order.createdAt));
  }, [dataset, scope]);
  useEffect(() => setPage(1), [dataset, groupBy, scope, detailView]);
  const visibleRows = [...summary.rows].sort((a,b)=>{const value=(r:typeof a)=>{switch(groupSort.key){case 'label':return r.label;case 'orders':return r.orders;case 'units':return r.units;case 'averageSoldPrice':return r.averageSoldPrice;case 'savings':return r.savings;case 'savingsUntrackedUnits':return r.savingsUntrackedUnits;case 'share':return r.share;default:return r.revenue;}};return compareReportValues(value(a),value(b),groupSort.descending)||a.key.localeCompare(b.key);}).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const visibleLines = [...soldLines].sort((a,b)=>{const value=(r:typeof a)=>{switch(lineSort.key){case 'order':return r.order.orderCode;case 'product':return r.item.productName;case 'campaign':return r.item.discountCampaignTitle;case 'quantity':return r.item.quantity;case 'unitPrice':return r.item.unitPrice;case 'total':return r.item.total;default:return Date.parse(r.order.createdAt);}};return compareReportValues(value(a),value(b),lineSort.descending)||a.item.id.localeCompare(b.item.id);}).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-5 pb-2">
        <div>
          <p className="text-[20px] font-semibold tracking-[-.035em] text-neutral-950">Facturación de promociones</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="w-44 shrink-0">
            <Select aria-label="Agrupar ofertas" variant="light" value={groupBy} disabled={detailView}
              options={[{value:'campaign',label:'Por campaña'}, {value:'product',label:'Por producto'}]}
              onValueChange={(value) => setGroupBy(value as PromotionGroupMode)}
              className="!h-9 !rounded-[10px] !border-neutral-200 !bg-[#f8f8f9] !text-[12px] !font-medium !shadow-none" />
          </div>
          <div className={adminTabListClass}>
            <button type="button" aria-pressed={!detailView} onClick={() => setDetailView(false)}
              className={adminTabClass(!detailView)}>
              Agrupado
            </button>
            <button type="button" aria-pressed={detailView} onClick={() => setDetailView(true)}
              className={adminTabClass(detailView)}>
              Cada venta
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div className="min-w-0 border-b border-neutral-200 py-3">
          <p className="text-[11px] font-medium text-neutral-500">Total facturado en ofertas</p>
          <p className="mt-1 text-[20px] font-semibold tracking-[-.025em] tabular-nums text-neutral-900">
            {formatCurrency(allSales.revenue)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-400">Suma de los precios realmente cobrados, sin envíos</p>
        </div>
        <div className="min-w-0 border-b border-neutral-200 py-3">
          <p className="text-[11px] text-neutral-500">Campañas de descuento</p>
          <p className="mt-1 text-[20px] font-semibold tracking-[-.025em] tabular-nums text-neutral-900">
            {formatCurrency(categoryCampaigns.revenue)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-400">Campañas identificadas al vender</p>
        </div>
        <div className="min-w-0 border-b border-neutral-200 py-3">
          <p className="text-[11px] text-neutral-500">Otras promociones</p>
          <p className="mt-1 text-[20px] font-semibold tracking-[-.025em] tabular-nums text-neutral-900">
            {formatCurrency(otherPromotions.revenue)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-400">Productos promocionales sin campaña asociada</p>
        </div>
        <div className="flex flex-wrap gap-x-7 gap-y-3 py-2 text-[12px] sm:col-span-2 xl:col-span-3">
          <span className="text-neutral-500">Unidades en oferta <strong className="ml-1 font-semibold tabular-nums text-neutral-900">{formatNumber(allSales.units)}</strong></span>
          <span className="text-neutral-500">Pedidos con oferta <strong className="ml-1 font-semibold tabular-nums text-neutral-900">{formatNumber(allSales.orders)}</strong></span>
          <span className="text-neutral-500">Participación en ventas de productos <strong className="ml-1 font-semibold tabular-nums text-neutral-900">{(allSales.share * 100).toFixed(1)}%</strong></span>
          <span className="text-neutral-500">Ahorro comprobado <strong className="ml-1 font-semibold tabular-nums text-emerald-700">{formatCurrency(allSales.savings)}</strong></span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 mb-4">
        <div className={adminTabListClass}>
        {([
          ['all', 'Todas'],
          ['campaign', 'Campañas'],
          ['other', 'Otras promos'],
        ] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={scope === value}
            onClick={() => setScope(value)}
            className={adminTabClass(scope===value)}>
            {label}
          </button>
        ))}
        </div>
        <span className="ml-auto text-[11px] text-neutral-500">Facturado en la selección: <strong className="font-semibold tabular-nums text-neutral-800">{formatCurrency(summary.revenue)}</strong></span>
      </div>

      {scope !== 'other' && (campaignsLoading || campaignsError || withoutSales.length > 0) ? (
        <section className="border-b border-neutral-200 py-4" aria-label="Campañas sin ventas registradas">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-neutral-800">Campañas sin ventas con estos filtros</h3>
            <p className="text-[11px] text-neutral-400">No suman facturación ni unidades al informe</p>
          </div>
          {campaignsLoading ? (
            <div role="status" aria-label="Cargando campañas" className="mt-3 space-y-2">
              <div className="h-4 w-52 motion-safe:animate-pulse rounded bg-neutral-100" />
              <div className="h-4 w-36 motion-safe:animate-pulse rounded bg-neutral-100" />
            </div>
          ) : campaignsError ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-red-700" role="alert">
              <span>No se pudo consultar el listado de campañas.</span>
              <button type="button" onClick={() => void refreshCampaigns()} className="font-semibold underline underline-offset-4">Reintentar</button>
            </div>
          ) : withoutSales.map(campaign => (
            <div key={campaign.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-neutral-100 py-2.5 first:mt-3">
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-neutral-800">{campaign.title}</p>
                <p className="mt-0.5 text-[11px] text-neutral-500">
                  {campaign.starts_on.split('-').reverse().join('/')} — {campaign.ends_on.split('-').reverse().join('/')} · {campaign.mode==='fixed_price'?formatCurrency(Number(campaign.fixed_price))+' precio fijo':Number(campaign.discount_percent)+'% de descuento'}
                  {!campaign.enabled ? ' · Deshabilitada' : ''}
                </p>
              </div>
              <span className="shrink-0 text-[11px] font-medium text-neutral-500">0 ventas vinculadas</span>
            </div>
          ))}
        </section>
      ) : null}

      <div className={REPORT_TABLE_REGION_CLASS+' '+REPORT_TABLE_SURFACE_CLASS} aria-busy={isLoading}>
        {detailView ? (
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead className={REPORT_TABLE_HEADER_CLASS}>
              <tr>
                <ReportSortableHeader label="Fecha de venta" column="date" sort={lineSort} onSort={sortLine} align="left"/>
                <ReportSortableHeader label="Pedido" column="order" sort={lineSort} onSort={sortLine} align="left"/>
                <ReportSortableHeader label="Producto" column="product" sort={lineSort} onSort={sortLine} align="left"/>
                <ReportSortableHeader label="Campaña / promoción" column="campaign" sort={lineSort} onSort={sortLine} align="left"/>
                <ReportSortableHeader label="Unidades" column="quantity" sort={lineSort} onSort={sortLine}/>
                <ReportSortableHeader label="Precio cobrado por unidad" column="unitPrice" sort={lineSort} onSort={sortLine}/>
                <ReportSortableHeader label="Total facturado" column="total" sort={lineSort} onSort={sortLine}/>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {isLoading ? <PromotionSkeleton columns={7}/> : visibleLines.map(({ item, order }) => (
                <tr key={item.id} className={REPORT_TABLE_ROW_CLASS}>
                  <td className="whitespace-nowrap px-5 py-3.5 text-neutral-500">{formatReportDateTime(order.createdAt)}</td>
                  <td className="px-4 py-3.5 font-medium text-neutral-700">{order.orderCode}</td>
                  <td className="px-4 py-3.5 font-medium text-neutral-900">{item.productName}</td>
                  <td className="px-4 py-3.5 text-neutral-500">{item.discountCampaignTitle ?? 'Otra promoción'}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatNumber(item.quantity)}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatCurrency(item.unitPrice)}</td>
                  <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-neutral-900">{formatCurrency(item.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
        <table className="w-full min-w-[1080px] text-left text-sm">
          <thead className={REPORT_TABLE_HEADER_CLASS}>
            <tr>
              <ReportSortableHeader label={groupBy === 'campaign' ? 'Campaña / promoción' : 'Producto'} column="label" sort={groupSort} onSort={sortGroup} align="left"/>
              <ReportSortableHeader label="Pedidos" column="orders" sort={groupSort} onSort={sortGroup}/>
              <ReportSortableHeader label="Unidades" column="units" sort={groupSort} onSort={sortGroup}/>
              {groupBy === 'product' ? <ReportSortableHeader label="Precio medio cobrado" column="averageSoldPrice" sort={groupSort} onSort={sortGroup}/> : null}
              <ReportSortableHeader label="Facturación real" column="revenue" sort={groupSort} onSort={sortGroup}/>
              <ReportSortableHeader label="Ahorro registrado" column="savings" sort={groupSort} onSort={sortGroup}/>
              <ReportSortableHeader label="Sin dato de ahorro" column="savingsUntrackedUnits" sort={groupSort} onSort={sortGroup}/>
              <ReportSortableHeader label="Participación" column="share" sort={groupSort} onSort={sortGroup}/>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {isLoading ? <PromotionSkeleton columns={groupBy==='product'?8:7}/> : visibleRows.map(row => (
              <tr key={row.key} className={REPORT_TABLE_ROW_CLASS}>
                <td className="px-5 py-3.5">
                  <p className="font-semibold text-neutral-900">{row.label}</p>
                  <p className="mt-0.5 text-[11px] font-normal text-neutral-400">{row.subtitle}</p>
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatNumber(row.orders)}</td>
                <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatNumber(row.units)}</td>
                {groupBy === 'product' ? (
                  <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{formatCurrency(row.averageSoldPrice)}</td>
                ) : null}
                <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-neutral-900">{formatCurrency(row.revenue)}</td>
                <td className="px-4 py-3.5 text-right tabular-nums text-emerald-700">{formatCurrency(row.savings)}</td>
                <td className="px-4 py-3.5 text-right tabular-nums text-neutral-500">{row.savingsUntrackedUnits ? `${formatNumber(row.savingsUntrackedUnits)} un.` : '—'}</td>
                <td className="px-5 py-3.5 text-right font-medium tabular-nums text-neutral-700">{(row.share * 100).toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
        {!isLoading && !(detailView ? soldLines.length : summary.rows.length) ? (
          <div className="px-5 py-10 text-center text-[13px] text-neutral-500">No se registraron ventas promocionales con estos filtros.</div>
        ) : null}
      </div>

      <p className="py-3 text-[11px] leading-5 text-neutral-500">
        Se excluyen pedidos cancelados y envíos. Cada importe se suma desde el total histórico de la línea de pedido; no se consulta el precio actual del producto.
        El ahorro solo se suma cuando el precio original quedó registrado en esa venta.
        {summary.savingsUntrackedUnits > 0
          ? ` ${formatNumber(summary.savingsUntrackedUnits)} unidades promocionales no tienen precio original histórico guardado, por lo que no se estima su ahorro.`
          : ''}
      </p>
      <div inert={isLoading} aria-busy={isLoading}><TablePagination page={page} pageSize={PAGE_SIZE} totalItems={detailView ? soldLines.length : summary.rows.length} onPageChange={setPage} /></div>
    </>
  );
}

function PromotionSkeleton({columns}:{columns:number}) {
  return Array.from({length:PAGE_SIZE},(_,row)=><tr key={row} aria-hidden="true" className="h-[60px] odd:bg-white even:bg-[#F3F4F6]">{Array.from({length:columns},(_,col)=><td key={col} className="px-4 py-3"><Skeleton height={12} width="65%" /></td>)}</tr>);
}

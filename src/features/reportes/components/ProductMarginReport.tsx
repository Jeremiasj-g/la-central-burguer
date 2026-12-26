'use client';

import { useMemo, useState } from 'react';
import { Info, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { adminTabClass, adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { ReportSortableHeader, compareReportValues, nextReportSort, type ReportSort } from './ReportSortableHeader';
import { REPORT_MARGIN_REGION_CLASS, REPORT_TABLE_SURFACE_CLASS, REPORT_TABLE_HEADER_CLASS, REPORT_TABLE_ROW_CLASS } from './report-table-layout';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { cn } from '@/shared/utils/cn';
import { formatCurrency } from '@/shared/utils/format.utils';
import type { ProductMarginAnalysis, ProductMarginRow } from '../utils/product-margin.utils';

type MarginFilter = 'all' | 'positive' | 'negative' | 'missing';

function money(value: number) { return formatCurrency(value); }
const normalizeSearch = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-AR');

export function ProductMarginReport({ analysis, isLoading }: { analysis: ProductMarginAnalysis; isLoading: boolean }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MarginFilter>('all');
  const [sort, setSort] = useState<ReportSort>({key:'margin',descending:true});
  const onSort=(key:string)=>{setSort(current=>nextReportSort(current,key,key!=='productName'));setPage(1);};
  const [page, setPage] = useState(1);
  const { rows, summary } = analysis;

  const filtered = useMemo(() => rows
    .filter(row => !query.trim() || normalizeSearch(`${row.productName} ${row.categoryName}`).includes(normalizeSearch(query.trim())))
    .filter(row => filter === 'all'
      || (filter === 'missing' && row.missingUnits > 0)
      || (filter === 'positive' && row.knownUnits > 0 && row.margin > 0)
      || (filter === 'negative' && row.knownUnits > 0 && row.margin < 0))
    .sort((a,b) => {
      const value=(row:ProductMarginRow):string|number|null=>{
        switch(sort.key){
          case 'productName':return row.productName;
          case 'units':return row.units;
          case 'averageSalePrice':return row.averageSalePrice;
          case 'unitCost':return row.unitCost;
          case 'sales':return row.sales;
          case 'cost':return row.knownUnits?row.cost:null;
          default:return row.knownUnits?row.margin:null;
        }
      };
      return compareReportValues(value(a),value(b),sort.descending)||a.productName.localeCompare(b.productName,'es')||a.key.localeCompare(b.key);
    }), [rows, query, filter, sort]);
  const maxPage = Math.max(1,Math.ceil(filtered.length/12));
  const currentPage = Math.min(page,maxPage);
  const visible = filtered.slice((currentPage-1)*12,currentPage*12);
  const lossCount = rows.filter(row=>row.knownUnits>0 && row.margin<0).length;

  return (
    <section className="min-w-0" aria-label="Rentabilidad bruta por producto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[20px] font-semibold tracking-[-.035em] text-neutral-950">Margen por producto</h2>
        <span className="text-[11px] font-medium text-neutral-500">Costos de recetas registrados por venta</span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Ventas de productos', value: money(summary.revenue), note: 'Sin tarifa de envío' },
          { label: 'Costo identificado', value: money(summary.cost), note: `${summary.coveredUnits} unidades con costo` },
          { label: 'Margen bruto identificado', value: money(summary.grossMargin), note: `${summary.marginPercent.toFixed(1)}% sobre ventas costeadas` },
          { label: 'Ventas sin costo completo', value: money(summary.uncoveredRevenue), note: `${summary.uncoveredUnits} unidades pendientes` },
        ].map(item=>(
          <div key={item.label} className="min-w-0 border-b border-neutral-200 py-3">
            <p className="text-[11px] font-medium text-neutral-500">{item.label}</p>
            <p className="mt-1 truncate text-[20px] font-semibold tracking-[-.025em] tabular-nums text-neutral-900" title={item.value}>{isLoading?'—':item.value}</p>
            <p className="mt-1 text-[11px] text-neutral-400">{item.note}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-neutral-500">
        <Info size={15} className="mt-0.5 shrink-0" strokeWidth={1.8}/>
        <p>Margen bruto de productos = ingreso de productos − costo de ingredientes conocido. <strong className="font-semibold">No es ganancia neta:</strong> aún faltan sueldos, gastos fijos, impuestos y otros costos. Los productos sin receta completa se excluyen del margen, no se toman como costo cero.
        {summary.estimatedUnits > 0 ? ` ${summary.estimatedUnits} unidades tienen costo reconstruido. Se utilizaron registros históricos de recetas y costos o valores confirmados previamente por el cliente, según su fuente. No fueron costos capturados originalmente al vender.` : ''}</p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className={adminTabListClass}>
          {([
            ['all','Todos'],['positive','Margen positivo'],['negative','Pérdidas'],['missing','Sin costear'],
          ] as const).map(([id,label])=>(
            <button key={id} type="button" onClick={()=>{setFilter(id);setPage(1);}} aria-pressed={filter===id}
              className={adminTabClass(filter===id)}>
              {label}{id==='negative' && lossCount>0 ? ` (${lossCount})` : ''}
            </button>
          ))}
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-neutral-200 bg-white px-3 sm:w-[195px]">
            <Search size={14} className="shrink-0 text-neutral-400"/>
            <input aria-label="Buscar producto" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} placeholder="Buscar producto" className="min-w-0 w-full bg-transparent text-[12px] text-neutral-900 outline-none placeholder:text-neutral-400" />
          </label>
        </div>
      </div>

      <div className={REPORT_MARGIN_REGION_CLASS+' mt-4 '+REPORT_TABLE_SURFACE_CLASS} aria-busy={isLoading}>
        <table className="w-full min-w-[780px] border-collapse text-left">
          <thead className={REPORT_TABLE_HEADER_CLASS}>
            <tr>
              <ReportSortableHeader label="Producto" column="productName" sort={sort} onSort={onSort} align="left"/>
              <ReportSortableHeader label="Unidades" column="units" sort={sort} onSort={onSort}/>
              <ReportSortableHeader label="Precio medio" column="averageSalePrice" sort={sort} onSort={onSort}/>
              <ReportSortableHeader label="Costo/u." column="unitCost" sort={sort} onSort={onSort}/>
              <ReportSortableHeader label="Ventas" column="sales" sort={sort} onSort={onSort}/>
              <ReportSortableHeader label="Costo" column="cost" sort={sort} onSort={onSort}/>
              <ReportSortableHeader label="Margen bruto" column="margin" sort={sort} onSort={onSort}/>
            </tr>
          </thead>
          <tbody>
            {!isLoading && visible.map((row:ProductMarginRow)=>(
              <tr key={row.key} className={REPORT_TABLE_ROW_CLASS}>
                <td className="px-4 py-3">
                  <p className="max-w-[260px] truncate font-medium text-neutral-900" title={row.productName}>{row.productName}</p>
                  <p className="mt-0.5 text-[10px] text-neutral-400">{row.missingUnits ? `${row.missingUnits} u. sin costo · ` : ''}{row.categoryName}</p>
                  {row.estimatedUnits>0 && <p className="mt-0.5 text-[10px] text-amber-700">{row.estimatedUnits} u. con costo reconstruido</p>}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{row.units}</td>
                <td className="px-3 py-3 text-right tabular-nums">{money(row.averageSalePrice)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{row.unitCost!==null?money(row.unitCost):'—'}</td>
                <td className="px-3 py-3 text-right tabular-nums">{money(row.sales)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{row.knownUnits ? money(row.cost) : '—'}</td>
                <td className={cn('px-4 py-3 text-right font-semibold tabular-nums',row.knownUnits===0?'text-neutral-400':row.margin<0?'text-rose-700':'text-emerald-700')}>
                  {row.knownUnits ? (
                    <span className="inline-flex items-center justify-end gap-1">
                      {row.margin<0?<TrendingDown size={13}/>:<TrendingUp size={13}/>}
                      {money(row.margin)}
                    </span>
                  ):'Sin costo'}
                  {row.knownUnits>0 && <p className="mt-0.5 text-[10px] font-normal text-neutral-400">{row.marginPercent.toFixed(1)}%{row.missingUnits>0?' · parcial':''}</p>}
                </td>
              </tr>
            ))}
            {!isLoading && visible.length===0 && <tr><td colSpan={7} className="px-4 py-12 text-center text-[12px] text-neutral-500">No hay productos para estos filtros.</td></tr>}
            {isLoading && Array.from({ length: 12 }, (_, index) => (
              <tr key={index} className="h-[60px] border-t border-neutral-100" aria-hidden="true">
                {Array.from({ length: 7 }, (_, cell) => (
                  <td key={cell} className="px-4 py-4">
                    <div className={'h-3 motion-safe:animate-pulse rounded bg-neutral-100 ' + (cell === 0 ? 'w-3/4' : 'ml-auto w-2/3')} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div inert={isLoading} aria-busy={isLoading}><TablePagination page={currentPage} pageSize={12} totalItems={filtered.length} onPageChange={setPage} /></div>
    </section>
  );
}

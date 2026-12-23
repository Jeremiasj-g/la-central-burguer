'use client';
import { useMemo,useState } from 'react';
import { ReportSortableHeader,compareReportValues,nextReportSort,type ReportSort } from '@/features/reportes/components/ReportSortableHeader';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import type { Field,ImportedRow } from '../types/pedidosya.types';
import { money } from './PedidosYaMetrics';
const columns:{key:Field|'platform_income';label:string;align:'left'|'right'}[]=[{key:'store',label:'Tienda',align:'left'},{key:'external_id',label:'Pedido',align:'left'},{key:'ordered_on',label:'Fecha',align:'left'},{key:'status_label',label:'Estado',align:'left'},{key:'gross',label:'Bruto',align:'right'},{key:'platform_income',label:'Ingreso neto',align:'right'}];
export function PedidosYaPreview({rows}:{rows:ImportedRow[]}){
 const [page,setPage]=useState(1),[sort,setSort]=useState<ReportSort>({key:'ordered_on',descending:true});
 const ordered=useMemo(()=>[...rows].sort((a,b)=>compareReportValues(a[sort.key as Field|'platform_income']??null,b[sort.key as Field|'platform_income']??null,sort.descending)),[rows,sort]);
 return <div className="mt-3"><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-[12px]"><thead className="bg-[#f8f8f9] text-[11px] text-neutral-500"><tr>{columns.map(c=><ReportSortableHeader key={c.key} column={c.key} label={c.label} align={c.align} sort={sort} onSort={key=>{setSort(s=>nextReportSort(s,key,c.align==='right'));setPage(1);}}/>)}</tr></thead><tbody className="divide-y divide-neutral-100">{ordered.slice((page-1)*10,page*10).map((r,i)=><tr key={i} className="hover:bg-neutral-50 transition-colors duration-200">{columns.map(c=><td key={c.key} className={'px-4 py-3 '+(c.align==='right'?'text-right tabular-nums font-medium':'')}>{c.align==='right'?money(typeof r[c.key]==='number'?Number(r[c.key]):null):r[c.key]??'—'}</td>)}</tr>)}</tbody></table></div><TablePagination page={page} pageSize={10} totalItems={rows.length} onPageChange={setPage}/></div>;
}

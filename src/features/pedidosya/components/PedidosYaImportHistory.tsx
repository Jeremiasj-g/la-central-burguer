'use client';
import { useMemo,useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { ReportSortableHeader,compareReportValues,nextReportSort,type ReportSort } from '@/features/reportes/components/ReportSortableHeader';
import { exportSimpleTableToExcel } from '@/features/reportes/utils/xlsx-export.utils';
import { PedidosYaExportButton } from './PedidosYaExportButton';
import { normalize } from '../utils/pedidosya-import.utils';
import type { ImportHistory } from '../types/pedidosya.types';
const columns:{key:keyof ImportHistory;label:string;align:'left'|'right'}[]=[{key:'filename',label:'Archivo',align:'left'},{key:'created_at',label:'Fecha',align:'left'},{key:'row_count',label:'Filas',align:'right'},{key:'inserted',label:'Nuevos',align:'right'},{key:'updated',label:'Actualizados',align:'right'},{key:'skipped',label:'Sin cambios',align:'right'}];
export function PedidosYaImportHistory({history,error,onRefresh}:{history:ImportHistory[]|null;error:string|null;onRefresh:()=>void}){
 const [query,setQuery]=useState(''),[page,setPage]=useState(1),[sort,setSort]=useState<ReportSort>({key:'created_at',descending:true});
 const ordered=useMemo(()=>[...(history??[])].filter(r=>normalize(r.filename).includes(normalize(query))).sort((a,b)=>compareReportValues(a[sort.key as keyof ImportHistory],b[sort.key as keyof ImportHistory],sort.descending)),[history,query,sort]);
 const safePage=Math.min(page,Math.max(1,Math.ceil(ordered.length/10))),loading=history===null&&!error;
 function exportHistory(){if(!ordered.length)return;exportSimpleTableToExcel({filename:'pedidosya-importaciones',sheetName:'Importaciones',columns:columns.map(c=>({header:c.label,key:c.key,width:c.key==='filename'?45:c.key==='created_at'?27:16,kind:c.align==='right'?'number' as const:'text' as const})),rows:ordered.map(r=>({...r}))});}
 return <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
 <div className="flex flex-wrap items-end justify-between gap-3 px-5 py-4"><div><h2 className="font-semibold">Últimas 100 importaciones</h2><label className="mt-3 grid gap-1 text-xs text-neutral-600">Buscar archivo<input type="search" placeholder="Buscar por nombre" value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} className="h-9 w-full rounded-[11px] border border-neutral-200 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-central-orange/25 sm:w-64"/></label></div><div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" size="sm" disabled={loading} onClick={onRefresh} className="!rounded-[11px] !text-[12px]"><RefreshCw size={14}/> Actualizar</Button><PedidosYaExportButton disabled={loading||!!error||!ordered.length} onClick={exportHistory}/></div></div>
 <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-[12px]"><thead className="bg-[#f8f8f9] text-[11px] text-neutral-500"><tr>{columns.map(c=><ReportSortableHeader key={c.key} column={c.key} label={c.label} align={c.align} sort={sort} onSort={key=>{setSort(s=>nextReportSort(s,key,c.align==='right'||key==='created_at'));setPage(1);}}/>)}</tr></thead><tbody className="divide-y divide-neutral-100">
 {loading?Array.from({length:4},(_,i)=><tr key={i}>{columns.map(c=><td className="px-4 py-3" key={c.key}><div className="h-4 animate-pulse rounded bg-neutral-100 motion-reduce:animate-none"/></td>)}</tr>):error?<tr><td colSpan={6} role="alert" className="px-5 py-10 text-center text-red-700">{error}</td></tr>:ordered.length?ordered.slice((safePage-1)*10,safePage*10).map(r=><tr key={r.id} className="hover:bg-neutral-50 transition-colors duration-200">{columns.map(c=><td key={c.key} className={'px-4 py-3 '+(c.align==='right'?'text-right font-medium tabular-nums':c.key==='filename'?'break-all font-medium':'whitespace-nowrap text-neutral-500')}>{c.key==='created_at'?new Date(r.created_at).toLocaleString('es-AR'):r[c.key]}</td>)}</tr>):<tr><td colSpan={6} className="px-5 py-10 text-center text-neutral-500">{query?'No hay archivos que coincidan con la búsqueda.':'Todavía no hay importaciones.'}</td></tr>}
 </tbody></table></div><TablePagination page={safePage} pageSize={10} totalItems={ordered.length} onPageChange={setPage}/>
 </section>;
}

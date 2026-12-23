'use client';
import { useState } from 'react';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { ReportSortableHeader } from '@/features/reportes/components/ReportSortableHeader';
import { Button } from '@/shared/components/ui/Button';
import type { Report,ReportRow,OrderSort,OrderSortKey } from '../types/pedidosya.types';
import { money } from './PedidosYaMetrics';
import { PedidosYaOrderDetail } from './PedidosYaOrderDetail';
const headers:{key:OrderSortKey;label:string;align:'left'|'right'}[]=[{key:'external_id',label:'Pedido / tienda',align:'left'},{key:'ordered_on',label:'Fecha',align:'left'},{key:'status_label',label:'Estado',align:'left'},{key:'gross',label:'Bruto',align:'right'},{key:'estimated_net',label:'Ingreso neto estimado',align:'right'}];
export function PedidosYaOrders({report,page,onPage,sort,onSort,loading,error:loadError}:{report:Report|null;page:number;onPage:(n:number)=>void;sort:OrderSort;onSort:(key:OrderSortKey)=>void;loading:boolean;error:string|null}){
 const [selected,setSelected]=useState<ReportRow|null>(null);
 function open(row:ReportRow){setSelected(row);}
 return <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
 <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-[12px]"><thead className="bg-[#f8f8f9] text-[11px] text-neutral-500"><tr>{headers.map(h=><ReportSortableHeader key={h.key} label={h.label} column={h.key} align={h.align} sort={sort} onSort={()=>onSort(h.key)}/>)}<th scope="col" className="border-b border-neutral-200 px-4 py-3 text-right font-medium">Acciones</th></tr></thead><tbody className="divide-y divide-neutral-100">
 {loading?Array.from({length:6},(_,i)=><tr key={i}>{Array.from({length:6},(_,j)=><td key={j} className="px-4 py-4"><div className="h-4 rounded bg-neutral-100 animate-pulse motion-reduce:animate-none"/></td>)}</tr>):loadError?<tr><td colSpan={6} role="alert" className="px-4 py-12 text-center text-red-700">{loadError}</td></tr>:report?.rows.map(row=><tr key={row.id} className="transition-colors duration-200 hover:bg-[#fafafa]"><td className="px-4 py-3"><span className="font-semibold">{row.external_id}</span><p className="text-xs text-neutral-500">{row.store}</p></td><td className="px-4 py-3 whitespace-nowrap">{String(row.ordered_on).split('-').reverse().join('/')}</td><td className="px-4 py-3"><span className={'inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium '+(row.status==='delivered'?'bg-emerald-50 text-emerald-700':row.status==='cancelled'?'bg-red-50 text-red-700':'bg-neutral-100 text-neutral-600')}>{row.status_label}</span></td><td className="px-4 py-3 text-right font-medium tabular-nums">{money(typeof row.gross==='number'?row.gross:null)}</td><td className="px-4 py-3 text-right font-medium tabular-nums">{money(row.estimated_net)}</td><td className="px-4 py-3 text-right"><Button variant="secondary" size="sm" type="button" onClick={()=>open(row)}>Ver</Button></td></tr>)}
 {!loading&&!loadError&&!report?.rows.length&&<tr><td colSpan={6} className="px-4 py-12 text-center text-neutral-500">No hay pedidos para los filtros seleccionados.</td></tr>}
 </tbody></table></div><TablePagination page={page} pageSize={20} totalItems={report?.stats.total??0} onPageChange={onPage}/>
 {selected&&!loading&&!loadError&&<PedidosYaOrderDetail key={selected.id} order={selected} onClose={()=>setSelected(null)}/>}
 </section>;
}

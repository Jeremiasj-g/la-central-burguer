'use client';
import { useState } from 'react';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { Button } from '@/shared/components/ui/Button';
import { linkOrder,getRevisions } from '../services/pedidosya.service';
import type { Report,ReportRow,Revision } from '../types/pedidosya.types';
import { money } from './PedidosYaMetrics';
export function PedidosYaOrders({report,page,onPage,onChange}:{report:Report;page:number;onPage:(n:number)=>void;onChange:()=>void}){
 const [selected,setSelected]=useState<ReportRow|null>(null),[code,setCode]=useState(''),[saving,setSaving]=useState(false),[error,setError]=useState(''),[revisions,setRevisions]=useState<Revision[]|null>(null);
 function open(row:ReportRow){setSelected(row);setCode('');setError('');setRevisions(null);}
 async function save(){if(!selected||!code.trim()||saving)return;setSaving(true);setError('');try{await linkOrder(selected.id,code);setSelected(null);onChange();}catch(e){setError(e instanceof Error?e.message:'No se pudo vincular.');}finally{setSaving(false);}}
 async function history(){if(!selected)return;try{setRevisions(await getRevisions(selected.id));}catch(e){setError(e instanceof Error?e.message:'No se pudo cargar el historial.');}}
 return <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
 <div className="overflow-x-auto"><table className="w-full min-w-[580px] text-left text-sm"><thead className="bg-neutral-50 text-xs text-neutral-500"><tr>{['Pedido / tienda','Fecha','Estado','Bruto','Ingreso estimado','Venta interna',''].map((v,i)=><th key={i} className="px-3 py-3 font-medium">{v}</th>)}</tr></thead><tbody className="divide-y divide-neutral-100">
 {report.rows.map(row=><tr key={row.id}><td className="px-3 py-3"><span className="font-semibold">{row.external_id}</span><p className="text-xs text-neutral-500">{row.store}</p></td><td className="px-3 py-3 whitespace-nowrap">{String(row.ordered_on).split('-').reverse().join('/')}</td><td className="px-3 py-3"><span className={row.status==='delivered'?'text-emerald-700':row.status==='cancelled'?'text-red-700':'text-neutral-600'}>{row.status_label}</span></td><td className="px-3 py-3 tabular-nums">{money(typeof row.gross==='number'?row.gross:null)}</td><td className="px-3 py-3 tabular-nums">{money(row.estimated_net)}</td><td className="px-3 py-3">{row.order_code??'Sin vincular'}</td><td className="px-3 py-3"><Button variant="secondary" size="sm" type="button" onClick={()=>open(row)}>Ver</Button></td></tr>)}
 {!report.rows.length&&<tr><td colSpan={7} className="px-4 py-12 text-center text-neutral-500">No hay pedidos para los filtros seleccionados.</td></tr>}
 </tbody></table></div><TablePagination page={page} pageSize={20} totalItems={report.stats.total} onPageChange={onPage}/>
 {selected&&<div className="border-t border-neutral-200 p-5" key={selected.id}><div className="flex justify-between gap-3"><h2 className="font-semibold">Pedido {selected.external_id}</h2><Button type="button" variant="secondary" size="sm" disabled={saving} onClick={()=>setSelected(null)}>Cerrar</Button></div>
 <p className="mt-2 whitespace-pre-wrap text-sm">{selected.raw_description||'Sin artículos informados.'}</p>
 {selected.cancellation_reason&&<p className="mt-2 text-sm text-red-700">{selected.cancellation_reason}</p>}
 <p className="mt-2 text-sm">Costo histórico: {money(selected.cost)} · Ingreso conciliable: {money(selected.reported_net)}</p>
 {selected.status==='delivered'&&!selected.internal_order_id&&<form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void save();}}><label className="text-xs text-neutral-600">Código de venta manual<input className="mt-1 block h-10 rounded-sm border border-neutral-300 px-3 text-sm" value={code} onChange={e=>setCode(e.target.value)} required maxLength={100} disabled={saving}/></label><Button type="submit" disabled={!code.trim()||saving}>{saving?'Vinculando…':'Vincular venta'}</Button></form>}
 <Button type="button" variant="secondary" size="sm" onClick={()=>void history()} className="mt-4">Historial de cambios</Button>
 {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
 {revisions&&<div className="mt-3 space-y-2">{revisions.length?revisions.map(r=><details key={r.id} className="rounded-sm border border-neutral-200 p-3 text-sm"><summary>{new Date(r.created_at).toLocaleString('es-AR')}</summary><dl className="mt-2">{Object.entries(r.next_row).filter(([key,value])=>r.previous_row[key as keyof typeof r.previous_row]!==value).map(([key,value])=><div key={key} className="break-words"><dt className="font-medium">{key}</dt><dd>{String(r.previous_row[key as keyof typeof r.previous_row]??'—')} → {String(value??'—')}</dd></div>)}</dl></details>):<p className="text-sm text-neutral-500">Sin cambios posteriores a la primera importación.</p>}</div>}
 </div>}
 </section>;
}

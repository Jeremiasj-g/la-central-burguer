'use client';
import { useState } from 'react';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { ReportSortableHeader } from '@/features/reportes/components/ReportSortableHeader';
import { formatCurrency } from '@/shared/utils/format.utils';
type Risk='loss'|'break_even'|'low'|'ok'|'unknown';
type Row={id:string;name:string;base:number;own:number|null;price:number|null;cost:number|null;profit:number|null;margin:number|null;kind:Risk};
const labels:Record<Risk,string>={loss:'Pérdida bruta',break_even:'Sin margen',low:'Margen reducido',ok:'Margen positivo',unknown:'Sin determinar'};
const colors:Record<Risk,string>={loss:'text-red-700',break_even:'text-red-700',low:'text-amber-800',ok:'text-emerald-700',unknown:'text-neutral-500'};
const fields=[['name','Producto'],['base','Habitual'],['own','Esta oferta'],['price','Menor precio'],['cost','Costo'],['profit','Margen $'],['margin','Margen %']] as const;
const money=(n:number|null)=>n===null?'—':formatCurrency(n);
export function CampaignProfitability({rows,loading,unavailable,threshold,onThreshold}:{rows:Row[];loading:boolean;unavailable:boolean;threshold:number|undefined;onThreshold:(value:number|undefined)=>void}){
 const [page,setPage]=useState(1);const [sort,setSort]=useState<{key:typeof fields[number][0];descending:boolean}>({key:'profit',descending:false});
 const sorted=[...rows].sort((a,b)=>{const x=a[sort.key],y=b[sort.key];if(x===null||y===null){if(x!==y)return x===null?1:-1;}else{const n=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es-AR',{sensitivity:'base'});if(n)return sort.descending?-n:n;}return a.name.localeCompare(b.name,'es-AR')||a.id.localeCompare(b.id);});
 const safe=Math.min(page,Math.max(1,Math.ceil(rows.length/10)));
 const risks=rows.filter(r=>r.kind==='loss'||r.kind==='break_even'),low=rows.filter(r=>r.kind==='low'),unknown=rows.filter(r=>r.kind==='unknown'),unchanged=rows.filter(r=>r.own!==null&&r.own>=r.base),overlap=rows.filter(r=>r.own!==null&&r.price!==null&&r.price<r.own);
 if(!rows.length)return null;
 return <section aria-label="Rentabilidad estimada" className="min-w-0 space-y-3 border-t border-neutral-200 pt-4">
 <div className="flex flex-wrap items-end justify-between gap-2"><h3 className="text-sm font-semibold">Rentabilidad estimada</h3><label className="text-[11px] text-neutral-500">Margen de referencia (%)<NumericInput kind="decimal" min={0} max={99.99} maxDecimals={2} value={threshold} onValueChange={onThreshold} placeholder="20" className="!mt-1 !h-8 !w-24 !shadow-none"/></label></div>
 <p className="text-xs text-neutral-500">Costo actual de receta; no incluye comisiones, mano de obra ni otros gastos. El margen se calcula con el menor precio posible durante la vigencia, incluyendo otras campañas habilitadas que se superponen. Referencia: {threshold??20}%.</p>
 {loading?<div role="status" className="space-y-2">{Array.from({length:Math.min(rows.length,5)},(_,i)=><div key={i} className="h-9 animate-pulse rounded bg-neutral-100 motion-reduce:animate-none"/>)}</div>:<>
 {unavailable&&<p role="alert" className="text-xs text-amber-800">No se pudieron consultar las recetas. Podés guardar igualmente, sin estimar el margen.</p>}
 {!!risks.length&&<p role="status" className="text-xs leading-5 text-red-700"><strong className="font-semibold">Precio igual o inferior al costo:</strong> {risks.map(r=>r.name+' (costo '+money(r.cost)+', margen '+money(r.profit)+')').join('; ')}. Podés continuar igualmente.</p>}
 {!!low.length&&<p className="text-xs leading-5 text-amber-800"><strong className="font-semibold">Margen reducido:</strong> {low.map(r=>r.name).join(', ')}.</p>}
 {!!unknown.length&&<p className="text-xs text-neutral-500">Sin costo o margen determinado: {unknown.map(r=>r.name).join(', ')}.</p>}
 {!!unchanged.length&&<p className="text-xs text-neutral-500">Sin rebaja: {unchanged.map(r=>r.name).join(', ')}. Esta campaña no reduce su precio habitual.</p>}
 {!!overlap.length&&<p className="text-xs text-neutral-500">Otra campaña puede aplicar un precio menor a: {overlap.map(r=>r.name).join(', ')}.</p>}
 <div className="overflow-x-auto rounded-[12px] border border-neutral-200"><table className="w-full min-w-[690px] text-left text-xs"><thead className="bg-neutral-50"><tr>{fields.map(([key,label])=><ReportSortableHeader key={key} column={key} label={label} sort={sort} align={key==='name'?'left':'right'} onSort={()=>{setSort(s=>({key,descending:s.key===key?!s.descending:false}));setPage(1);}}/>)}<th scope="col" className="px-3 py-2 text-left font-medium">Estado</th></tr></thead><tbody className="divide-y divide-neutral-100">{sorted.slice((safe-1)*10,safe*10).map(r=><tr key={r.id}><td className="px-3 py-2 font-medium">{r.name}</td>{[r.base,r.own,r.price,r.cost,r.profit].map((v,i)=><td key={i} className={'px-3 py-2 text-right tabular-nums '+(i===4?colors[r.kind]:'')}>{money(v)}</td>)}<td className={'px-3 py-2 text-right tabular-nums '+colors[r.kind]}>{r.margin===null?'—':r.margin.toLocaleString('es-AR',{maximumFractionDigits:1})+'%'}</td><td className={'px-3 py-2 '+colors[r.kind]}>{labels[r.kind]}</td></tr>)}</tbody></table><TablePagination page={safe} pageSize={10} totalItems={rows.length} onPageChange={setPage}/></div>
 </>}
 </section>;
}

'use client';
import { useState } from 'react';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { ReportSortableHeader,compareReportValues } from '@/features/reportes/components/ReportSortableHeader';
import { formatCurrency } from '@/shared/utils/format.utils';
import styles from './campaign-editor.module.css';

type Risk='loss'|'break_even'|'low'|'ok'|'unknown';
type Row={id:string;name:string;base:number;own:number|null;price:number|null;cost:number|null;profit:number|null;margin:number|null;kind:Risk};
const labels:Record<Risk,string>={loss:'Pérdida bruta',break_even:'Sin margen',low:'Margen reducido',ok:'Margen positivo',unknown:'Sin determinar'};
const colors:Record<Risk,string>={loss:'text-red-700',break_even:'text-red-700',low:'text-amber-800',ok:'text-emerald-700',unknown:'text-neutral-500'};
const fields=[['name','Producto'],['base','Habitual'],['own','Esta oferta'],['price','Menor precio'],['cost','Costo'],['profit','Margen $'],['margin','Margen %']] as const;
const widths=[22,10.5,10.5,11,10.5,11,10,14.5];
const PAGE_SIZE=10;
const money=(n:number|null)=>n===null?'—':formatCurrency(n);

export function CampaignProfitability({rows,loading,unavailable,threshold,onThreshold,showThreshold}:{rows:Row[];loading:boolean;unavailable:boolean;threshold:number|undefined;onThreshold:(value:number|undefined)=>void;showThreshold:boolean}){
 const [page,setPage]=useState(1);
 const [sort,setSort]=useState<{key:typeof fields[number][0];descending:boolean}>({key:'name',descending:false});
 const sorted=[...rows].sort((a,b)=>compareReportValues(a[sort.key],b[sort.key],sort.descending)||a.name.localeCompare(b.name,'es-AR')||a.id.localeCompare(b.id));
 const safe=Math.min(page,Math.max(1,Math.ceil(rows.length/PAGE_SIZE)));
 const visible=sorted.slice((safe-1)*PAGE_SIZE,safe*PAGE_SIZE);
 const risks=rows.filter(r=>r.kind==='loss'||r.kind==='break_even'),low=rows.filter(r=>r.kind==='low'),unknown=rows.filter(r=>r.kind==='unknown'),unchanged=rows.filter(r=>r.own!==null&&r.own>=r.base),overlap=rows.filter(r=>r.own!==null&&r.price!==null&&r.price<r.own);
 const hasWarnings=unavailable||risks.length>0||low.length>0||unknown.length>0||unchanged.length>0||overlap.length>0;
 return <section aria-label="Rentabilidad estimada" className="min-w-0 space-y-3 border-t border-neutral-200 pt-4">
 <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2">
  <h3 className="text-sm font-semibold text-neutral-900">Rentabilidad estimada</h3>
  <div className={styles.switchSlot+" min-h-10 items-center justify-end"}>
   <label data-active={showThreshold} aria-hidden={!showThreshold} className={styles.switchLayer+" flex items-center justify-end gap-3 text-[11px] font-medium text-neutral-500"}>Margen de referencia (%)<NumericInput aria-label="Margen de referencia (%)" disabled={!showThreshold} kind="decimal" min={0} max={99.99} maxDecimals={2} value={threshold} zeroAsEmpty={false} onValueChange={onThreshold} placeholder="Ej.: 20" className="!h-9 !w-24 !rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] !text-[13px] !font-normal !text-neutral-900 placeholder:!text-neutral-400 !shadow-none focus:!bg-white focus:!border-central-orange/45 transition-colors duration-200 motion-reduce:transition-none"/></label><p data-active={!showThreshold} aria-hidden={showThreshold} className={styles.switchLayer+" text-right text-[11px] text-neutral-500"}>Margen de referencia: <span className="font-medium tabular-nums text-neutral-700">{(threshold??20).toLocaleString('es-AR')}%</span></p>
  </div>
 </div>
 <p className="text-xs leading-5 text-neutral-500">Costo actual de receta; no incluye comisiones, mano de obra ni otros gastos. El margen se calcula con el menor precio posible durante la vigencia, incluyendo campañas superpuestas.</p>
 <div className="overflow-hidden rounded-[12px] border border-neutral-200">
  <div className={styles.tableViewport+" custom-scrollbar overflow-auto"} aria-busy={loading}>
   <table className="w-full min-w-[890px] table-fixed text-left text-xs">
    <colgroup>{widths.map((width,i)=><col key={i} style={{width:width+'%'}}/>)}</colgroup>
    <thead className="sticky top-0 z-[1] bg-neutral-50"><tr>{fields.map(([key,label])=><ReportSortableHeader key={key} column={key} label={label} sort={sort} align={key==='name'?'left':'right'} onSort={()=>{setSort(s=>({key,descending:s.key===key?!s.descending:false}));setPage(1);}}/>)}<th scope="col" className="border-b border-neutral-200 px-3 py-3 text-left font-medium">Estado</th></tr></thead>
    <tbody className="divide-y divide-neutral-100">
     {loading&&rows.length?Array.from({length:Math.min(visible.length,6)},(_,i)=><tr key={i} className="h-11 animate-pulse motion-reduce:animate-none">{widths.map((_,j)=><td key={j} className="px-3 py-2"><div className="h-3 rounded bg-neutral-100"/></td>)}</tr>):!rows.length?<tr><td colSpan={8} className="h-32 px-4 text-center text-neutral-500">Seleccioná productos o categorías para calcular su rentabilidad.</td></tr>:visible.map(r=><tr key={r.id} className="h-11 transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-50">
     <td className="truncate px-3 py-2 font-medium" title={r.name}>{r.name}</td>
     {[r.base,r.own,r.price,r.cost,r.profit].map((v,i)=><td key={i} className={'whitespace-nowrap px-3 py-2 text-right tabular-nums '+(i===4?colors[r.kind]:'')}>{money(v)}</td>)}
     <td className={'whitespace-nowrap px-3 py-2 text-right tabular-nums '+colors[r.kind]}>{r.margin===null?'—':r.margin.toLocaleString('es-AR',{maximumFractionDigits:1})+'%'}</td>
     <td className={'truncate px-3 py-2 '+colors[r.kind]} title={labels[r.kind]}>{labels[r.kind]}</td></tr>)}
    </tbody>
   </table>
  </div>
  <TablePagination page={safe} pageSize={PAGE_SIZE} totalItems={rows.length} onPageChange={setPage}/>
 </div>
 <div className="border-t border-neutral-100 pt-3">
  <h4 className="mb-2 text-xs font-medium text-neutral-700">Advertencias de rentabilidad</h4>
  <div className={styles.warningsViewport+" custom-scrollbar space-y-1.5 overflow-y-auto pr-2 text-xs leading-5"} role="status" aria-live="polite">
   {loading&&rows.length>0?<p className="text-neutral-500">Consultando costos de recetas…</p>:!rows.length?<p className="text-neutral-500">Las advertencias aparecerán aquí al seleccionar productos.</p>:<>
   {unavailable&&<p className="text-amber-800">No se pudieron consultar las recetas. Podés guardar igualmente, sin estimar el margen.</p>}
   {risks.length>0&&<p className="text-red-700"><strong className="font-semibold">Precio igual o inferior al costo:</strong> {risks.map(r=>r.name+' (costo '+money(r.cost)+', margen '+money(r.profit)+')').join('; ')}. Podés continuar igualmente.</p>}
   {low.length>0&&<p className="text-amber-800"><strong className="font-semibold">Margen reducido:</strong> {low.map(r=>r.name).join(', ')}.</p>}
   {unknown.length>0&&<p className="text-neutral-500">Sin costo o margen determinado: {unknown.map(r=>r.name).join(', ')}.</p>}
   {unchanged.length>0&&<p className="text-neutral-500">Sin rebaja: {unchanged.map(r=>r.name).join(', ')}. Esta campaña no reduce su precio habitual.</p>}
   {overlap.length>0&&<p className="text-neutral-500">Otra campaña puede aplicar un precio menor a: {overlap.map(r=>r.name).join(', ')}.</p>}
   {!hasWarnings&&<p className="text-emerald-700">Sin advertencias para los productos seleccionados.</p>}
   </>}
  </div>
 </div>
 </section>;
}

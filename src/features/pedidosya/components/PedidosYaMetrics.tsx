import { formatCurrency } from '@/shared/utils/format.utils';
import type { Stats } from '../types/pedidosya.types';
export function money(n:number|null|undefined){return n==null?'—':formatCurrency(n);}
function metricNumber(n:number|null){return n===null?'—':Number(n).toLocaleString('es-AR',{maximumFractionDigits:1});}
function Metric({label,value,note}:{label:string;value:string;note?:string}){
 return <div className="min-w-0 border-b border-neutral-200 px-4 py-4 sm:border-b-0"><p className="text-xs text-neutral-500">{label}</p><p className="mt-1 break-words text-2xl font-semibold tracking-tight text-neutral-900 tabular-nums">{value}</p>{note&&<p className="mt-1 text-xs text-neutral-500">{note}</p>}</div>;
}
export function PedidosYaMetrics({stats:s,tab}:{stats:Stats;tab:'Resumen'|'Rentabilidad'|'Operaciones'}){
 if(tab==='Operaciones')return <section className="grid grid-cols-2 divide-neutral-200 rounded-xl border border-neutral-200 bg-white sm:grid-cols-4 sm:divide-x">
  <Metric label="Preparación promedio" value={s.preparation_minutes==null?'—':metricNumber(s.preparation_minutes)+' min'}/>
  <Metric label="Entrega promedio" value={s.delivery_minutes==null?'—':metricNumber(s.delivery_minutes)+' min'}/>
  <Metric label="Retiro a entrega" value={s.pickup_delivery_minutes==null?'—':metricNumber(s.pickup_delivery_minutes)+' min'}/>
  <Metric label="Cancelación" value={s.total?metricNumber(s.cancelled/s.total*100)+'%':'—'} note={s.cancelled+' de '+s.total+' pedidos'}/>
 </section>;
 const charges=[['Descuento del local',s.store_discount],['Publicidad',s.advertising],['Impuestos',s.taxes],['Comisión PedidosYa',s.commission],['Pagos online',s.online_fee],['Gastos operativos',s.operational_fee],['Otros cargos',s.other_fee]] as const;
 return <div className="space-y-5">
 <section className="grid grid-cols-2 divide-neutral-200 rounded-xl border border-neutral-200 bg-white sm:grid-cols-4 sm:divide-x">
  <Metric label="Facturación entregada" value={money(s.gross)} note={s.gross_count+' / '+s.delivered+' con importe'}/>
  <Metric label="Ingreso estimado" value={money(s.estimated_net)} note={s.net_count+' / '+s.delivered+' con ingreso disponible'}/>
  <Metric label="Recuperación" value={s.net_gross&&s.estimated_net!==null&&s.gross_count===s.delivered&&s.net_count===s.delivered?metricNumber(s.estimated_net/s.net_gross*100)+'%':'—'} note="Sobre pedidos entregados con ingreso y bruto"/>
  <Metric label={tab==='Resumen'?'Pedidos entregados':'Margen de contribución'} value={tab==='Resumen'?String(s.delivered):money(s.contribution)} note={tab==='Resumen'?s.cancelled+' cancelados':s.margin_count+' / '+s.delivered+' con costo histórico'}/>
 </section>
 {tab==='Resumen'&&<section className="grid grid-cols-2 divide-neutral-200 rounded-xl border border-neutral-200 bg-white sm:grid-cols-4 sm:divide-x"><Metric label="Ticket promedio" value={money(s.gross_count&&s.gross!==null?s.gross/s.gross_count:null)} note={s.gross_count+' pedidos con importe'}/><Metric label="Ingreso total del reporte" value={money(s.platform_income)} note="Incluye cancelaciones"/><Metric label="Importe de pago" value={money(s.payout)}/><Metric label="Conciliación de plataforma" value={money(s.reported_net)} note={s.reported_count+' / '+s.total+' con datos completos'}/></section>}
 {tab==='Rentabilidad'?<section className="rounded-xl border border-neutral-200 bg-white p-5"><h2 className="mb-3 font-semibold">Deducciones informadas</h2>{charges.map(([label,value])=><div key={label} className="flex justify-between gap-4 border-b border-neutral-100 py-3 text-sm"><span>{label}</span><span className="font-medium tabular-nums">{money(value)}</span></div>)}<p className="mt-3 text-xs text-neutral-500">Los importes ausentes no se consideran cero. El margen solo incluye ventas vinculadas con costo histórico completo.</p></section>:<p className="text-sm text-neutral-500">{s.linked} de {s.delivered} pedidos entregados vinculados con ventas internas. El ingreso estimado no equivale a una transferencia bancaria.</p>}
 </div>;
}

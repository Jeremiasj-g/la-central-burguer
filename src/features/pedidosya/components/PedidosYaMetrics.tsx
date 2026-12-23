import { formatCurrency } from '@/shared/utils/format.utils';
import type { Stats } from '../types/pedidosya.types';
import { officialNet, roundMoney } from '../utils/pedidosya-finance.utils';
export function money(n:number|null|undefined){return n==null?'—':formatCurrency(n);}
function metricNumber(n:number|null){return n===null?'—':Number(n).toLocaleString('es-AR',{maximumFractionDigits:1});}
function Metric({label,value,note}:{label:string;value:string;note?:string}){
 return <div className="min-w-0 border-b border-neutral-200 px-4 py-4 sm:border-b-0"><p className="text-xs text-neutral-500">{label}</p><p className="mt-1 break-words text-2xl font-semibold tracking-tight text-neutral-900 tabular-nums">{value}</p>{note&&<p className="mt-1 text-xs text-neutral-500">{note}</p>}</div>;
}
export function PedidosYaMetrics({stats:s,tab}:{stats:Stats;tab:'Resumen'|'Operaciones'}){
 if(tab==='Operaciones')return <section className="grid grid-cols-2 divide-neutral-200 rounded-xl border border-neutral-200 bg-white sm:grid-cols-4 sm:divide-x">
  <Metric label="Preparación promedio" value={s.preparation_minutes==null?'—':metricNumber(s.preparation_minutes)+' min'}/>
  <Metric label="Entrega promedio" value={s.delivery_minutes==null?'—':metricNumber(s.delivery_minutes)+' min'}/>
  <Metric label="Retiro a entrega" value={s.pickup_delivery_minutes==null?'—':metricNumber(s.pickup_delivery_minutes)+' min'}/>
  <Metric label="Cancelación" value={s.total?metricNumber(s.cancelled/s.total*100)+'%':'—'} note={s.cancelled+' de '+s.total+' pedidos'}/>
 </section>;
 const net=officialNet(s);
 const deliveredNet=s.net_count===s.delivered?s.estimated_net:null;
 const gross=s.gross_count===s.delivered?s.gross:null;
 const charges=[['Descuento del local',s.store_discount],['Publicidad',s.advertising],['Impuestos',s.taxes],['Comisión PedidosYa',s.commission],['Pagos online',s.online_fee],['Gastos operativos',s.operational_fee],['Otros cargos',s.other_fee]] as const;
 const deduction=gross!==null&&deliveredNet!==null?roundMoney(gross-deliveredNet):null;
 const otherAdjustments=net!==null&&deliveredNet!==null?roundMoney(net-deliveredNet):null;
 const listed=charges.every(([,v])=>v!==null)?roundMoney(charges.reduce((sum,[,v])=>sum+(v??0),0)):null;
 const difference=deduction!==null&&listed!==null?roundMoney(deduction-listed):null;
 return <div className="space-y-5">
 <section className="grid gap-5 rounded-xl border border-neutral-200 bg-white p-5 lg:grid-cols-[1fr_1fr]">
  <div className="min-w-0 rounded-xl bg-[#f0faf4] p-5"><p className="text-sm font-medium text-emerald-900">Ingreso neto final · PedidosYa</p><p className="mt-2 break-words text-3xl font-semibold tracking-tight text-emerald-800 tabular-nums sm:text-4xl">{money(net)}</p><p className="mt-2 text-xs text-emerald-900">Luego de comisiones, impuestos, descuentos y ajustes del reporte. Se suma a Reportes; no descuenta costos de elaboración.</p>{net===null&&<p role="alert" className="mt-3 text-sm text-amber-800">Falta el ingreso informado de {s.total-s.platform_count} pedidos. No se suma un neto incompleto.</p>}</div>
  <dl className="space-y-3 text-sm"><div className="flex justify-between gap-3"><dt>Facturación de entregados</dt><dd className="font-medium tabular-nums">{money(gross)}</dd></div><div className="flex justify-between gap-3"><dt>Deducciones netas de entregados</dt><dd className="font-medium tabular-nums">{money(deduction)}</dd></div><div className="flex justify-between gap-3 border-t border-neutral-100 pt-3"><dt>Ingreso neto de entregados</dt><dd className="font-semibold tabular-nums">{money(deliveredNet)}</dd></div><div className="flex justify-between gap-3"><dt>Ajustes de cancelados / otros estados</dt><dd className="font-medium tabular-nums">{money(otherAdjustments)}</dd></div><div className="flex justify-between gap-3 border-t border-neutral-200 pt-3 font-semibold"><dt>Neto final</dt><dd className="tabular-nums text-emerald-700">{money(net)}</dd></div></dl>
 </section>
 <section className="grid grid-cols-2 divide-neutral-200 rounded-xl border border-neutral-200 bg-white sm:grid-cols-4 sm:divide-x">
  <Metric label="Pedidos entregados" value={String(s.delivered)} note={s.cancelled+' cancelados'}/>
  <Metric label="Ticket promedio" value={money(s.gross_count&&s.gross!==null?s.gross/s.gross_count:null)}/>
  <Metric label="Recuperación de entregados" value={gross&&deliveredNet!==null?metricNumber(deliveredNet/gross*100)+'%':'—'}/>
  <Metric label="Importe de pago" value={money(s.payout)} note="Según el Excel, no acreditación verificada"/>
 </section>
 <section className="rounded-xl border border-neutral-200 bg-white p-5"><h2 className="mb-3 font-semibold">Detalle de deducciones de pedidos entregados</h2>{charges.map(([label,value])=><div key={label} className="flex justify-between gap-4 border-b border-neutral-100 py-3 text-sm"><span>{label}</span><span className="font-medium tabular-nums">{money(value)}</span></div>)}{difference!==null&&difference!==0&&<div className="flex justify-between gap-4 py-3 text-sm"><span>Otros ajustes / diferencia del reporte</span><span className="font-medium tabular-nums">{money(difference)}</span></div>}<p className="mt-3 text-xs text-neutral-500">Se toma el ingreso estimado oficial, sin descontar dos veces los cargos. Los importes ausentes no se consideran cero.</p></section>
 </div>;
}

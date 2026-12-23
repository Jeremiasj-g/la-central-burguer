import { CircleDollarSign } from 'lucide-react';
import { AnimatedValue } from '@/shared/components/ui/AnimatedValue';
import { FinancialDistributionBar } from '@/shared/components/ui/FinancialDistributionBar';
import { formatCurrency } from '@/shared/utils/format.utils';
import type { Stats } from '../types/pedidosya.types';
import { officialNet, roundMoney } from '../utils/pedidosya-finance.utils';
export function money(n:number|null|undefined){return n==null?'—':formatCurrency(n);}
function metricNumber(n:number|null){return n===null?'—':Number(n).toLocaleString('es-AR',{maximumFractionDigits:1});}
function Metric({label,value,note}:{label:string;value:string;note?:string}){
 return <div className="min-w-0 border-b border-neutral-200 px-4 py-4 sm:border-b-0"><p className="text-xs text-neutral-500">{label}</p><p className="mt-1 break-words text-2xl font-semibold tracking-tight text-neutral-900 tabular-nums">{value}</p>{note&&<p className="mt-1 text-xs text-neutral-500">{note}</p>}</div>;
}
const balanceCardClass = 'relative min-w-0 overflow-hidden rounded-[24px] bg-[#191b20] p-5 text-white shadow-soft sm:p-7';
const balanceContentClass = 'relative mt-6 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]';

function BalanceRow({label,value,separated=false,total=false,warning=false}:{label:string;value:number|null;separated?:boolean;total?:boolean;warning?:boolean}){
 return <div className={`flex min-w-0 items-baseline justify-between gap-3 ${separated?'border-t border-white/10 pt-3':''}`}>
  <dt className={`min-w-0 ${total?'font-medium text-white/85':'text-white/65'}`}>{label}</dt>
  <dd className={`max-w-[58%] shrink-0 break-words text-right font-medium tabular-nums ${total?'text-xl font-semibold text-[#c7f0d7]':warning?'text-amber-200':'text-white'}`}>{total&&value!==null?<AnimatedValue value={value} formatter={formatCurrency}/>:money(value)}</dd>
 </div>;
}

export function PedidosYaBalanceSkeleton(){
 return <div className={`${balanceCardClass} animate-pulse motion-reduce:animate-none`} aria-hidden="true">
  <div className="flex items-center justify-between"><div className="h-3 w-44 rounded bg-white/10"/><div className="size-10 rounded-[13px] bg-white/10"/></div>
  <div className={balanceContentClass}>
   <div className="flex flex-col justify-center gap-3"><div className="h-3 w-36 rounded bg-white/10"/><div className="h-[clamp(2.35rem,5vw,4.15rem)] w-3/4 rounded bg-white/10"/><div className="h-3 w-full rounded bg-white/10"/><div className="h-3 w-2/3 rounded bg-white/10"/></div>
   <div className="space-y-3 border-t border-white/10 pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">{Array.from({length:5},(_,i)=><div key={i} className={`flex h-5 items-center justify-between gap-3 ${i===2||i===4?'mt-3':''}`}><div className="h-3 w-1/2 rounded bg-white/10"/><div className="h-4 w-1/4 rounded bg-white/10"/></div>)}</div>
  </div>
  <div className="mt-6 space-y-2.5 border-t border-white/10 pt-4"><div className="h-2.5 rounded-full bg-white/10"/><div className="flex flex-wrap justify-between gap-2"><div className="h-3 w-32 rounded bg-white/10"/><div className="h-3 w-40 rounded bg-white/10"/></div></div>
 </div>;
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
 // The difference against the official final net includes deductions and all signed adjustments.
 const finalDeductions=gross!==null&&net!==null?roundMoney(gross-net):null;
 const showDistribution=gross!==null&&gross>0&&net!==null&&net>=0&&finalDeductions!==null&&finalDeductions>=0;
 const listed=charges.every(([,v])=>v!==null)?roundMoney(charges.reduce((sum,[,v])=>sum+(v??0),0)):null;
 const difference=deduction!==null&&listed!==null?roundMoney(deduction-listed):null;
 return <div className="space-y-5">
 <section aria-label="Balance comercial de PedidosYa" className={balanceCardClass}>
  <div className="pointer-events-none absolute -right-16 -top-20 h-60 w-60 rounded-full bg-central-orange/10 blur-[60px]" aria-hidden="true"/>
  <header className="relative flex items-center justify-between gap-3">
   <h2 className="text-[11px] font-semibold uppercase tracking-[.14em] text-white/55">Balance comercial · PedidosYa</h2>
   <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] border border-white/10 bg-white/[.08] text-white/85" aria-hidden="true"><CircleDollarSign size={20} strokeWidth={1.7}/></div>
  </header>
  <div className={balanceContentClass}>
   <div className="flex min-w-0 flex-col justify-center">
    <p className="text-[13px] font-medium text-white/65">Ingreso neto final · PedidosYa</p>
    <p className="mt-2 break-words text-[clamp(2.35rem,5vw,4.15rem)] font-semibold leading-none tracking-[-.06em] tabular-nums text-[#c7f0d7]">{net===null?'—':<AnimatedValue value={net} formatter={formatCurrency}/>}</p>
    <p className="mt-4 max-w-lg text-xs leading-relaxed text-white/60">Luego de comisiones, impuestos, descuentos y ajustes del reporte. Se suma a Reportes; no descuenta costos de elaboración.</p>
    {net===null&&<p role="alert" className="mt-3 text-sm text-amber-200">Falta el ingreso informado de {s.total-s.platform_count} pedidos. No se suma un neto incompleto.</p>}
   </div>
   <dl className="min-w-0 space-y-3 border-t border-white/10 pt-5 text-sm lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
    <BalanceRow label="Facturación de entregados" value={gross}/>
    <BalanceRow label="Deducciones netas de entregados" value={deduction}/>
    <BalanceRow label="Ingreso neto de entregados" value={deliveredNet} separated/>
    <BalanceRow label="Ajustes de cancelados / otros estados" value={otherAdjustments} warning={otherAdjustments!==null&&otherAdjustments<0}/>
    <BalanceRow label="Neto final" value={net} separated total/>
   </dl>
  </div>
  {showDistribution&&<div className="relative mt-6 border-t border-white/10 pt-4">
   <FinancialDistributionBar
    total={gross}
    segments={[
     {key:'net',label:'Ingreso neto final',amount:net,color:'#c7f0d7'},
     {key:'deductions',label:'Deducciones y ajustes netos',amount:finalDeductions,color:'#EC0050'},
    ]}
    formatAmount={formatCurrency}
    showAmounts
   />
  </div>}
  {gross!==null&&net!==null&&!showDistribution&&(gross!==0||net!==0)&&<p className="relative mt-4 text-xs text-white/60">Los importes de este período no permiten una distribución porcentual del bruto.</p>}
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

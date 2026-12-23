import type { Stats } from '../types/pedidosya.types';
import { officialNet } from '../utils/pedidosya-finance.utils';
import { money } from './PedidosYaMetrics';

export function PedidosYaSettlements({stats}:{stats:Stats|null}){
 if(!stats)return null;
 const fields=[['Importe de pago',stats.payout],['Efectivo ya cobrado',stats.cash],['Deuda con PedidosYa',stats.debt],['Ingreso conciliado',stats.reported_count===stats.total?stats.reported_net:null]] as const;
 return <section className="rounded-xl border border-neutral-200 bg-white p-5">
  <h2 className="font-semibold">Liquidación informada por PedidosYa</h2>
  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{fields.map(([label,value])=><div key={label}><p className="text-xs text-neutral-500">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{money(value)}</p></div>)}</div>
  <div className="mt-5 border-t border-neutral-100 pt-4"><p className="text-xs text-neutral-500">Ingreso neto final del reporte</p><p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">{money(officialNet(stats))}</p></div>
  <p className="mt-3 text-xs text-neutral-500">Importe de pago + efectivo ya cobrado − deuda. Los importes proceden del Excel; no confirman una acreditación bancaria.</p>
 </section>;
}

import 'server-only';
import type { PrivateMetricsResult } from './private-metrics.schema';

const money=new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'});
const n=new Intl.NumberFormat('es-AR');
// Nombres del catálogo son datos, nunca Markdown/HTML ejecutable.
const cell=(value:string)=>value.replace(/[\r\n\t]/g,' ').replace(/[\\`*_[\]<>|~$!&]/g,char=>'\\'+char);
export function renderPrivateAnswer(result:PrivateMetricsResult){
  const lines=[result.kind==='summary'?'## Resumen de ventas':'## Ranking de clientes',`Período: ${result.from} al ${result.to}.`];
  if(result.kind==='summary')lines.push(
    `- **Facturación bruta:** ${money.format(result.grossAmountArs)}`,
    `- Pedidos no cancelados: ${n.format(result.validOrders)}`,
    `- Pedidos cancelados: ${n.format(result.cancelledOrders)}`,
    `- Clientes vinculados: ${n.format(result.linkedCustomers)}`);
  else if(!result.rows.length)lines.push('No hay clientes vinculados con pedidos no cancelados en el período.');
  else lines.push('| Cliente | Facturación | Pedidos |\n| --- | ---: | ---: |\n'+result.rows.map(row=>`| ${cell(row.customer)} | ${money.format(row.amountArs)} | ${n.format(row.orderCount)} |`).join('\n'));
  if(result.kind==='ranking')lines.push(`Clientes coincidentes: ${n.format(result.matchingCustomers)}. Orden por ${result.metric==='amount'?'facturación':'pedidos'}.`);
  lines.push(`Pedidos sin cliente vinculado: ${n.format(result.unlinkedOrders)} (no integran el ranking).`,
    'Fuente: Supabase DEV · orders-v1. Pedidos no cancelados según fecha de creación, incluye envío. No equivale a dinero cobrado ni ganancia neta. No se consultó Gemini.');
  return lines.join('\n\n');
}

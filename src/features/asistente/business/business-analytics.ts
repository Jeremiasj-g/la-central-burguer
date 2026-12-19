import { businessToday } from '../private/private-metrics.schema';

export type OrderAnalyticsInput={from:string;to:string;groupBy:'day'|'month'|'status'|'source'|'deliveryMethod';status:string;deliveryMethod:string;sortBy:'period'|'amount'|'orders';limit:number};
export type ProductSalesInput={from:string;to:string;groupBy:'product'|'category';sortBy:'units'|'revenue'|'grossMargin';limit:number};
export type OrderAnalyticsRow={created_at:string;status:string;total:number;source:string;delivery_method:string};
export type ProductSalesRow={product_name:string;category_name:string|null;quantity:number;total:number;total_cost_snapshot:number|null;cost_snapshot_status:string|null};
const cents=(n:number)=>Math.round(n*100);

export function aggregateOrders(rows:readonly OrderAnalyticsRow[],v:OrderAnalyticsInput,source:string){
  const groups=new Map<string,{label:string;orders:number;amount:number;cancelled:number}>();
  for(const row of rows){
    const day=businessToday(new Date(row.created_at));
    const label=v.groupBy==='day'?day:v.groupBy==='month'?day.slice(0,7):v.groupBy==='status'?row.status:v.groupBy==='source'?row.source:row.delivery_method;
    const g=groups.get(label)??{label,orders:0,amount:0,cancelled:0};
    g.orders++;
    if(row.status==='cancelado')g.cancelled++;else g.amount+=cents(row.total);
    groups.set(label,g);
  }
  const result=[...groups.values()].map(g=>({...g,amount:g.amount/100}));
  result.sort((a,b)=>v.sortBy==='period'?a.label.localeCompare(b.label):b[v.sortBy]-a[v.sortBy]||a.label.localeCompare(b.label));
  return {source,from:v.from,to:v.to,totalGroups:result.length,rows:result.slice(0,v.limit),currency:'ARS',criteria:'Importe bruto no cancelado con envío; orders incluye estados seleccionados, no equivale a cobros.'};
}
export function aggregateProductSales(rows:readonly ProductSalesRow[],v:ProductSalesInput,source:string){
  const groups=new Map<string,{name:string;units:number;revenue:number;cost:number;missing:number}>();
  for(const row of rows){
    const name=(v.groupBy==='product'?row.product_name:row.category_name)||'Sin categoría histórica';
    const entry=groups.get(name)??{name,units:0,revenue:0,cost:0,missing:0};
    entry.units+=row.quantity;entry.revenue+=cents(row.total);
    if(row.cost_snapshot_status!=='complete'||row.total_cost_snapshot===null)entry.missing++;
    else entry.cost+=cents(row.total_cost_snapshot);
    groups.set(name,entry);
  }
  const result=[...groups.values()].map(g=>({name:g.name,units:g.units,revenue:g.revenue/100,grossMargin:g.missing?null:(g.revenue-g.cost)/100,missingCostRows:g.missing}));
  if(v.sortBy==='grossMargin'&&result.some(r=>r.grossMargin===null))throw Error('No se puede ordenar por rentabilidad con costos incompletos');
  result.sort((a,b)=>(b[v.sortBy]??0)-(a[v.sortBy]??0)||a.name.localeCompare(b.name));
  return {source,from:v.from,to:v.to,totalGroups:result.length,rows:result.slice(0,v.limit),currency:'ARS',criteria:'Snapshot por nombre histórico, margen bruto de líneas sin envío ni gastos; no es ganancia neta.'};
}

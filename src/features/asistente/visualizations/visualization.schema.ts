import { z } from 'zod';

// Contrato de transporte v1. Sin HTML, código ni configuración arbitraria de gráficos.
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const ms = Date.parse(value);
  return value.slice(0,4)!=='0000' && Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===value;
});
const label=z.string().min(1).max(300).regex(/^[^\u0000-\u001f\u007f]+$/);
const count=z.number().int().nonnegative().safe();
const number=z.number().finite().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
const amount=number.nonnegative();
const source=z.literal('synthetic-business-v2 · escenario ficticio');
const meta={source,from:date,to:date,currency:z.literal('ARS')};
const synthetic={...meta,classification:z.literal('synthetic'),unlinkedOrders:count};
const base={invocation:z.number().int().min(1).max(6)};
const summary=z.object({kind:z.literal('summary'),...synthetic,grossAmountArs:amount,validOrders:count,cancelledOrders:count,linkedCustomers:count}).strict();
const ranking=z.object({kind:z.literal('ranking'),...synthetic,metric:z.enum(['amount','orders']),limit:z.number().int().min(1).max(20),matchingCustomers:count,
  rows:z.array(z.object({customer:label,amountArs:amount,orderCount:count}).strict()).max(20)}).strict();
const grouped=z.object({...meta,totalGroups:count,criteria:label,rows:z.array(z.object({label,orders:count,amount,cancelled:count}).strict()).max(50)}).strict();
const productSales=z.object({...meta,totalGroups:count,criteria:label,rows:z.array(z.object({name:label,units:amount,revenue:amount,grossMargin:number.nullable(),missingCostRows:count}).strict()).max(50)}).strict();
const orderQuery=z.object({groupBy:z.enum(['day','month','status','source','deliveryMethod']),
  status:z.enum(['valid','all','cancelado','entregado','pendiente','aceptado','en_preparacion','listo','en_camino']),
  deliveryMethod:z.enum(['all','retiro_local','delivery']),sortBy:z.enum(['period','amount','orders']),limit:z.number().int().min(1).max(50)}).strict();
const productQuery=z.object({groupBy:z.enum(['product','category']),sortBy:z.enum(['units','revenue','grossMargin']),limit:z.number().int().min(1).max(50)}).strict();
const unique=(values:readonly string[])=>new Set(values).size===values.length;

export const visualizationPartSchema=z.discriminatedUnion('type',[
  z.object({...base,type:z.literal('sales-summary'),data:summary}).strict(),
  z.object({...base,type:z.literal('customer-ranking'),data:ranking}).strict(),
  z.object({...base,type:z.literal('order-groups'),query:orderQuery,data:grouped}).strict(),
  z.object({...base,type:z.literal('product-sales'),query:productQuery,data:productSales}).strict(),
]).refine(part=>{
  const {from,to}=part.data;
  if(from>to||(Date.parse(to)-Date.parse(from))/86400000>=366)return false;
  switch(part.type){
    case 'sales-summary': return part.data.linkedCustomers<=part.data.validOrders&&part.data.unlinkedOrders<=part.data.validOrders;
    case 'customer-ranking': return part.data.rows.length===Math.min(part.data.matchingCustomers,part.data.limit)&&unique(part.data.rows.map(row=>row.customer));
    case 'order-groups': return part.data.rows.length===Math.min(part.data.totalGroups,part.query.limit)&&unique(part.data.rows.map(row=>row.label))&&part.data.rows.every(row=>row.cancelled<=row.orders);
    case 'product-sales': return part.data.rows.length===Math.min(part.data.totalGroups,part.query.limit)&&unique(part.data.rows.map(row=>row.name))&&part.data.rows.every(row=>(row.grossMargin===null)===(row.missingCostRows>0));
  }
},'Resultado estructurado inconsistente.');
export type VisualizationPart=z.infer<typeof visualizationPartSchema>;

export const visualizationEnvelopeSchema=z.object({
  version:z.literal(1),
  parts:z.array(visualizationPartSchema).min(1).max(6),
}).strict().refine(({parts})=>new Set(parts.map(p=>p.invocation)).size===parts.length&&parts.every((p,i)=>i===0||parts[i-1].invocation<p.invocation),'Invocaciones duplicadas o desordenadas.');
export type VisualizationEnvelope=z.infer<typeof visualizationEnvelopeSchema>;

export function parseVisualizationEnvelope(value:unknown):VisualizationEnvelope|null {
  const parsed=visualizationEnvelopeSchema.safeParse(value);
  return parsed.success&&new TextEncoder().encode(JSON.stringify(parsed.data)).length<=65536?parsed.data:null;
}

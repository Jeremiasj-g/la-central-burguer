import 'server-only';
import { visualizationPartSchema, parseVisualizationEnvelope, type VisualizationPart } from './visualization.schema';

type VisualRequest =
  | {type:'sales-summary'|'customer-ranking';input:{from:string;to:string}}
  | {type:'order-groups';input:{from:string;to:string;groupBy:string;status:string;deliveryMethod:string;sortBy:string;limit:number}}
  | {type:'product-sales';input:{from:string;to:string;groupBy:string;sortBy:string;limit:number}};
export type {VisualRequest};

export function buildVisualization(request:VisualRequest,result:unknown,invocation:number):VisualizationPart|null {
  const {type,input}=request;
  const {from,to,...query}=input;
  const parsed=visualizationPartSchema.safeParse({type,invocation,data:result,...(type==='order-groups'||type==='product-sales'?{query}:{})});
  if(!parsed.success||parsed.data.data.from!==from||parsed.data.data.to!==to)return null;
  return parsed.data;
}

/** Un único evento al final del turno. No se incluye en prompts ni en auditoría. */
export function buildVisualizationEnvelope(parts:readonly VisualizationPart[]){
  return parseVisualizationEnvelope({version:1,parts:[...parts].sort((a,b)=>a.invocation-b.invocation)});
}

import 'server-only';
import { aggregateOrders, aggregateProductSales, type OrderAnalyticsInput, type ProductSalesInput } from './business-analytics';

export const SYNTHETIC_AGENT_SOURCE='synthetic-business-v2 · escenario ficticio';
type Page={search:string;active:'all'|'active'|'inactive';offset:number;limit:number};
type Period={from:string;to:string};
const ingredients=[
  {id:'i1',name:'Pan demo',type:'panificados',unit:'unidad',unit_cost:500,active:true},
  {id:'i2',name:'Carne demo',type:'proteina',unit:'kg',unit_cost:9000,active:true},
  {id:'i3',name:'Cheddar demo',type:'lacteos',unit:'kg',unit_cost:7000,active:true},
  {id:'i4',name:'Papa demo',type:'verduras',unit:'kg',unit_cost:1500,active:true},
  {id:'i5',name:'Salsa demo',type:'otros',unit:'kg',unit_cost:3000,active:false},
];
const products=[
  {id:'p1',name:'Burger Demo Clásica',current_price:6500,active:true,available:true,categories:{name:'Hamburguesas demo'}},
  {id:'p2',name:'Burger Demo Cheddar',current_price:8000,active:true,available:true,categories:{name:'Hamburguesas demo'}},
  {id:'p3',name:'Papas Demo',current_price:3000,active:true,available:true,categories:{name:'Guarniciones demo'}},
  {id:'p4',name:'Combo Demo',current_price:10000,active:true,available:true,categories:{name:'Combos demo'}},
  {id:'p5',name:'Burger Demo Histórica',current_price:6000,active:false,available:false,categories:{name:'Hamburguesas demo'}},
];
const recipes=[
  {product:'p1',ingredient:'i1',quantity:1,unit:'unidad'},{product:'p1',ingredient:'i2',quantity:0.15,unit:'kg'},
  {product:'p2',ingredient:'i1',quantity:1,unit:'unidad'},{product:'p2',ingredient:'i2',quantity:0.18,unit:'kg'},
  {product:'p2',ingredient:'i3',quantity:0.05,unit:'kg'},{product:'p3',ingredient:'i4',quantity:0.25,unit:'kg'},
];
const components=[{product:'p4',component:'p2',quantity:1},{product:'p4',component:'p3',quantity:1}];
type Order={id:string;customer:string;created_at:string;status:string;source:string;delivery_method:string;delivery:number};
const orders:Order[]=[
  {id:'o1',customer:'Cliente ficticio 01',created_at:'2026-10-10T18:00:00Z',status:'entregado',source:'web',delivery_method:'retiro_local',delivery:0},
  {id:'o2',customer:'Cliente ficticio 02',created_at:'2026-11-02T18:00:00Z',status:'entregado',source:'web',delivery_method:'delivery',delivery:1000},
  {id:'o3',customer:'Cliente ficticio 01',created_at:'2026-11-25T18:00:00Z',status:'entregado',source:'mostrador',delivery_method:'retiro_local',delivery:0},
  {id:'o4',customer:'Cliente ficticio 03',created_at:'2026-12-05T18:00:00Z',status:'entregado',source:'web',delivery_method:'delivery',delivery:1000},
  {id:'o5',customer:'Cliente ficticio 01',created_at:'2026-12-10T18:00:00Z',status:'entregado',source:'mostrador',delivery_method:'retiro_local',delivery:0},
  {id:'o6',customer:'Cliente ficticio 02',created_at:'2026-12-12T18:00:00Z',status:'pendiente',source:'web',delivery_method:'delivery',delivery:1000},
  {id:'o7',customer:'Cliente ficticio 03',created_at:'2026-12-16T18:00:00Z',status:'cancelado',source:'web',delivery_method:'delivery',delivery:1000},
];
const lines=[
  {order:'o1',product:'p1',quantity:2,price:6000,cost:2400},
  {order:'o2',product:'p2',quantity:3,price:7500,cost:2900},
  {order:'o3',product:'p3',quantity:2,price:2500,cost:500},
  {order:'o4',product:'p2',quantity:4,price:8000,cost:3000},
  {order:'o5',product:'p1',quantity:3,price:6500,cost:2500},
  {order:'o5',product:'p3',quantity:2,price:3000,cost:600},
  {order:'o6',product:'p4',quantity:2,price:10000,cost:4000},
  {order:'o7',product:'p2',quantity:50,price:8000,cost:3000},
];
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const matches=(s:string,term:string)=>norm(s).includes(norm(term));
const product=(id:string)=>products.find(p=>p.id===id)!;
const ingredient=(id:string)=>ingredients.find(i=>i.id===id)!;
function paginate<T extends {name:string;active:boolean}>(rows:T[],v:Page){
  const filtered=rows.filter(r=>matches(r.name,v.search)&&(v.active==='all'||r.active===(v.active==='active'))).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  return {source:SYNTHETIC_AGENT_SOURCE,total:filtered.length,offset:v.offset,rows:filtered.slice(v.offset,v.offset+v.limit)};
}
export function fixtureIngredients(v:Page&{includeCost:boolean}){
  return paginate(ingredients.map(({name,type,unit,active,unit_cost})=>({name,type,unit,active,...(v.includeCost?{unit_cost}:{})})),v);
}
export function fixtureProducts(v:Page){
  return paginate(products.map(({name,current_price,active,available,categories})=>({name,current_price,active,available,categories})),v);
}
export function fixtureRecipes(v:{product:string;ingredient:string;limit:number}){
  const selected=recipes.filter(r=>matches(product(r.product).name,v.product)&&matches(ingredient(r.ingredient).name,v.ingredient));
  const comps=v.product?components.filter(r=>matches(product(r.product).name,v.product)):[];
  return {source:SYNTHETIC_AGENT_SOURCE,total:selected.length,rows:selected.slice(0,v.limit).map(r=>({quantity:r.quantity,unit:r.unit,ingredients:{name:ingredient(r.ingredient).name,unit:ingredient(r.ingredient).unit},products:{name:product(r.product).name,active:product(r.product).active}})),componentCount:comps.length,components:comps.slice(0,v.limit).map(r=>({quantity:r.quantity,product:{name:product(r.product).name},component:{name:product(r.component).name}})),criteria:'Relaciones directas solamente; si total supera filas, resultado parcial.'};
}
function selectedOrders(v:Period){return orders.filter(o=>o.created_at.slice(0,10)>=v.from&&o.created_at.slice(0,10)<=v.to);}
function gross(o:Order){return lines.filter(l=>l.order===o.id).reduce((sum,l)=>sum+l.quantity*l.price,0)+o.delivery;}
export function fixtureSummary(v:Period){
  const all=selectedOrders(v),valid=all.filter(o=>o.status!=='cancelado');
  return {source:SYNTHETIC_AGENT_SOURCE,classification:'synthetic',currency:'ARS',from:v.from,to:v.to,kind:'summary',grossAmountArs:valid.reduce((sum,o)=>sum+gross(o),0),validOrders:valid.length,cancelledOrders:all.length-valid.length,linkedCustomers:new Set(valid.map(o=>o.customer)).size,unlinkedOrders:0};
}
export function fixtureRanking(v:Period&{metric:'amount'|'orders';limit:number}){
  const groups=new Map<string,{customer:string;amountArs:number;orderCount:number}>();
  for(const o of selectedOrders(v).filter(o=>o.status!=='cancelado')){
    const g=groups.get(o.customer)??{customer:o.customer,amountArs:0,orderCount:0};g.amountArs+=gross(o);g.orderCount++;groups.set(o.customer,g);
  }
  const ranked=[...groups.values()].sort((a,b)=>(v.metric==='amount'?b.amountArs-a.amountArs:b.orderCount-a.orderCount)||a.customer.localeCompare(b.customer));
  return {source:SYNTHETIC_AGENT_SOURCE,classification:'synthetic',currency:'ARS',from:v.from,to:v.to,kind:'ranking',metric:v.metric,limit:v.limit,matchingCustomers:ranked.length,unlinkedOrders:0,rows:ranked.slice(0,v.limit)};
}
export function fixtureOrders(v:OrderAnalyticsInput){
  const rows=selectedOrders(v).filter(o=>(v.status==='all'||(v.status==='valid'?o.status!=='cancelado':o.status===v.status))&&(v.deliveryMethod==='all'||(o.delivery_method===v.deliveryMethod&&o.source!=='pedidosya'))).map(o=>({...o,total:gross(o)}));
  return aggregateOrders(rows,v,SYNTHETIC_AGENT_SOURCE);
}
export function fixtureProductSales(v:ProductSalesInput){
  const ids=new Set(selectedOrders(v).filter(o=>o.status!=='cancelado').map(o=>o.id));
  return aggregateProductSales(lines.filter(l=>ids.has(l.order)).map(l=>({product_name:product(l.product).name,category_name:product(l.product).categories.name,quantity:l.quantity,total:l.price*l.quantity,total_cost_snapshot:l.cost*l.quantity,cost_snapshot_status:'complete'})),v,SYNTHETIC_AGENT_SOURCE);
}

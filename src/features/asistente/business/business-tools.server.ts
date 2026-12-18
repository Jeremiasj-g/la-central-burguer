import 'server-only';
import { EVIDENCE_MARKER } from './business-origin';
import { tool } from 'ai';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { businessToday, privateMetricsInputSchema, privateMetricsResultSchema } from '../private/private-metrics.schema';

export const BUSINESS_STEPS = 5;
export const BUSINESS_CALLS = 6;
const page = z.object({
  search:z.string().trim().max(100).regex(/^[\p{L}\p{N} .'-]*$/u),
  active:z.enum(['all','active','inactive']),
  offset:z.number().int().min(0).max(500),
  limit:z.number().int().min(1).max(50),
}).strict();
const isoDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const period = z.object({from:isoDate,to:isoDate}).strict();
const ranking = period.extend({metric:z.enum(['amount','orders']),limit:z.number().int().min(1).max(20)}).strict();
const productSales = period.extend({groupBy:z.enum(['product','category']),sortBy:z.enum(['units','revenue','grossMargin']),limit:z.number().int().min(1).max(50)}).strict();
const term=z.string().trim().max(100).regex(/^[\p{L}\p{N} .'-]*$/u);
const orderAnalytics=period.extend({
  groupBy:z.enum(['day','month','status','source','deliveryMethod']),
  status:z.enum(['valid','all','cancelado','entregado','pendiente','aceptado','en_preparacion','listo','en_camino']),
  deliveryMethod:z.enum(['all','retiro_local','delivery']),
  sortBy:z.enum(['period','amount','orders']),
  limit:z.number().int().min(1).max(50),
}).strict();
const recipe = z.object({product:term,ingredient:term,limit:z.number().int().min(1).max(50)}).strict();
type Source = {name:string;detail:string;durationMs:number;outcome:'completed'|'error'|'interrupted';local?:string};
export type BusinessEvidence = Source[];
const money = (n:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'}).format(n);
const safeCell=(s:string)=>s.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/[\\|<>`*_[\]]/g,'\\$&');
function checkPeriod(input:{from:string;to:string}) {
  const checked=privateMetricsInputSchema.safeParse({kind:'summary',from:input.from,to:input.to});
  if(!checked.success||input.to>businessToday())throw Error('Período inválido');
}
const match=(term:string)=>term.replace(/[%_\\]/g,'');
const scope='Supabase DEV · datos del entorno de pruebas';
const cents=(n:number)=>Math.round(n*100);
function bounded<T>(data:T[]|null,error:unknown,count:number|null,max:number):T[]{
  if(error||!data||count===null||count>max||data.length!==count)throw Error('Consulta incompleta o fuera de límite');
  return data;
}

export function createBusinessTools(client:SupabaseClient, signal:AbortSignal, evidence:BusinessEvidence) {
  let calls=0;
  async function run<T>(name:string,detail:string,read:(s:AbortSignal)=>Promise<{value:T;local?:string}>):Promise<T>{
    if(signal.aborted||calls>=BUSINESS_CALLS)throw Error('Límite de herramientas alcanzado');
    calls++;
    const started=performance.now(),slot=evidence.length;
    evidence.push({name,detail,durationMs:0,outcome:'interrupted'});
    const s=AbortSignal.any([signal,AbortSignal.timeout(8000)]);
    let outcome:Source['outcome']='error',local:string|undefined;
    try{
      const {data,error}=await client.rpc('get_current_access_context').abortSignal(s);
      if(error||!data?.active||!Array.isArray(data.roles)||!data.roles.includes('admin')||s.aborted)throw Error('Acceso denegado');
      const result=await read(s);
      if(s.aborted||JSON.stringify(result.value).length>24000)throw Error('Resultado fuera de límite');
      local=result.local;outcome='completed';return result.value;
    }catch{outcome=s.aborted?'interrupted':'error';throw Error('No se pudo verificar la consulta. Reducí el alcance o reintentá.');}
    finally{
      const durationMs=Math.round(performance.now()-started);
      evidence[slot]={name,detail,durationMs,outcome,...(local?{local}:{})};
      console.info('[assistant.business.tool]',JSON.stringify({name,outcome,durationMs}));
    }
  }
  return {
    listIngredients:tool({
      description:'Busca o lista ingredientes actuales no eliminados. search vacío para todos; active all permite activos e inactivos. Paginación offset y limit. Incluye unidad y tipo; includeCost true solamente si es necesario consultar costos. No incluye proveedores.',
      inputSchema:page.extend({includeCost:z.boolean()}),
      execute:input=>run('Ingredientes','Catálogo vigente: ingredientes, unidad y estado',async s=>{
        const v=page.extend({includeCost:z.boolean()}).parse(input);
        let q=client.from('ingredients').select(v.includeCost?'name,type,unit,unit_cost,active':'name,type,unit,active',{count:'exact'}).is('deleted_at',null);
        if(v.search)q=q.ilike('name','%'+match(v.search)+'%');
        if(v.active!=='all')q=q.eq('active',v.active==='active');
        const {data,error,count}=await q.order('name').order('id').range(v.offset,v.offset+v.limit-1).abortSignal(s);
        if(error||!data||count===null)throw Error('Catalog unavailable');
        return {value:{source:scope,total:count,offset:v.offset,rows:data}};
      }),
    }),
    listProducts:tool({
      description:'Busca o lista productos comerciales actuales no eliminados, con categoría, precio, disponibilidad y estado. search vacío para todos. Paginación offset y limit.',
      inputSchema:page,
      execute:input=>run('Productos','Catálogo vigente: nombre, categoría, precio y estado',async s=>{
        const v=page.parse(input);
        let q=client.from('products').select('name,current_price,active,available,categories(name)',{count:'exact'}).is('deleted_at',null);
        if(v.search)q=q.ilike('name','%'+match(v.search)+'%');
        if(v.active!=='all')q=q.eq('active',v.active==='active');
        const {data,error,count}=await q.order('name').order('id').range(v.offset,v.offset+v.limit-1).abortSignal(s);
        if(error||!data||count===null)throw Error('Catalog unavailable');
        return {value:{source:scope,total:count,offset:v.offset,rows:data}};
      }),
    }),
    getRecipes:tool({
      description:'Consulta composición directa de productos por nombre parcial, o productos que llevan un ingrediente directamente. product puede ser vacío si se especifica ingredient; indica componentes de recetas compuestas por separado. No calcula costo recursivo ni afirma que una relación indirecta no exista.',
      inputSchema:recipe,
      execute:input=>run('Recetas','Composición directa vigente e ingredientes/componentes',async s=>{
        const v=recipe.parse(input);
        if(!v.product&&!v.ingredient)throw Error('Filtro requerido');
        let q=client.from('product_ingredients').select('quantity,unit,ingredients!inner(name,unit),products!inner(name,active)',{count:'exact'}).is('products.deleted_at',null);
        if(v.product)q=q.ilike('products.name','%'+match(v.product)+'%');
        if(v.ingredient)q=q.ilike('ingredients.name','%'+match(v.ingredient)+'%');
        const {data,error,count}=await q.order('id').limit(v.limit).abortSignal(s);
        if(error||!data||count===null)throw Error('Recipe unavailable');
        let components:unknown[]=[];let componentCount=0;
        if(v.product){
          const {data:rows,error:err,count:total}=await client.from('product_recipe_components')
            .select('quantity,product:products!product_recipe_components_product_id_fkey!inner(name),component:products!product_recipe_components_component_product_id_fkey(name)',{count:'exact'})
            .is('product.deleted_at',null).ilike('product.name','%'+match(v.product)+'%').order('id').limit(v.limit).abortSignal(s);
          if(err||!rows||total===null)throw Error('Component unavailable');
          components=rows;componentCount=total;
        }
        return {value:{source:scope,total:count,rows:data,componentCount,components,criteria:'Relaciones directas solamente; si total supera filas, resultado parcial.'}};
      }),
    }),
    getSalesSummary:tool({
      description:'Ventas brutas de pedidos no cancelados por fecha de creación argentina, incluye envío, no equivale a cobros ni ganancias. Fechas ISO inclusivas, máximo 366 días y hasta hoy.',
      inputSchema:period,
      execute:input=>run('Ventas',period.parse(input).from+' a '+period.parse(input).to,async s=>{
        const v=period.parse(input);checkPeriod(v);
        const {data,error}=await client.rpc('assistant_private_metrics',{p_kind:'summary',p_from:v.from,p_to:v.to,p_metric:null,p_limit:null}).abortSignal(s);
        const result=privateMetricsResultSchema.parse(data);
        if(error||result.kind!=='summary'||result.from!==v.from||result.to!==v.to)throw Error('Metrics unavailable');
        return {value:result};
      }),
    }),
    getTopCustomers:tool({
      description:'Ranking de clientes vinculados por facturación bruta o cantidad de pedidos no cancelados, fechas ISO hasta hoy. El modelo recibe alias por posición; los nombres reales se presentan sólo en una tabla local al usuario. No hay datos de contacto.',
      inputSchema:ranking,
      execute:input=>run('Clientes',ranking.parse(input).from+' a '+ranking.parse(input).to,async s=>{
        const v=ranking.parse(input);checkPeriod(v);
        const {data,error}=await client.rpc('assistant_private_metrics',{p_kind:'ranking',p_from:v.from,p_to:v.to,p_metric:v.metric,p_limit:v.limit}).abortSignal(s);
        const result=privateMetricsResultSchema.parse(data);
        if(error||result.kind!=='ranking'||result.from!==v.from||result.to!==v.to||result.metric!==v.metric||result.limit!==v.limit)throw Error('Metrics unavailable');
        const local=['**Ranking verificado (datos locales)**','| Cliente | Facturación | Pedidos |','| --- | ---: | ---: |',
          ...result.rows.map(row=>'| '+safeCell(row.customer)+' | '+money(row.amountArs)+' | '+row.orderCount+' |')].join('\n');
        return {value:{...result,rows:result.rows.map((row,index)=>({...row,customer:'Cliente del ranking '+(index+1)}))},local};
      }),
    }),
    analyzeOrders:tool({
      description:'Análisis flexible de pedidos por día, mes, estado, origen o modalidad de entrega. Filtros de estado y entrega, fechas ISO inclusivas. Por defecto status valid excluye cancelados; si se incluyen cancelados se separa su importe de la facturación válida. Hasta 1000 pedidos; reducir período si excede.',
      inputSchema:orderAnalytics,
      execute:input=>run('Ventas',orderAnalytics.parse(input).from+' a '+orderAnalytics.parse(input).to+' · agrupación '+orderAnalytics.parse(input).groupBy,async s=>{
        const v=orderAnalytics.parse(input);checkPeriod(v);
        const end=new Date(v.to+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);
        let q=client.from('orders').select('created_at,status,total,source,delivery_method',{count:'exact'})
          .gte('created_at',v.from+'T00:00:00-03:00').lt('created_at',end.toISOString().slice(0,10)+'T00:00:00-03:00');
        if(v.status==='valid')q=q.neq('status','cancelado');
        else if(v.status!=='all')q=q.eq('status',v.status);
        if(v.deliveryMethod!=='all')q=q.eq('delivery_method',v.deliveryMethod).neq('source','pedidosya');
        const {data,error,count}=await q.order('id').limit(1000).abortSignal(s);
        const groups=new Map<string,{label:string;orders:number;amount:number;cancelled:number}>();
        for(const row of bounded(data,error,count,1000)){
          const day=businessToday(new Date(row.created_at));
          const label=v.groupBy==='day'?day:v.groupBy==='month'?day.slice(0,7):v.groupBy==='status'?row.status:v.groupBy==='source'?row.source:row.delivery_method;
          const g=groups.get(label)??{label,orders:0,amount:0,cancelled:0};
          g.orders++;
          if(row.status==='cancelado')g.cancelled++;else g.amount+=cents(row.total);
          groups.set(label,g);
        }
        const result=[...groups.values()].map(g=>({...g,amount:g.amount/100}));
        result.sort((a,b)=>v.sortBy==='period'?a.label.localeCompare(b.label):b[v.sortBy]-a[v.sortBy]||a.label.localeCompare(b.label));
        return {value:{source:scope,from:v.from,to:v.to,totalGroups:result.length,rows:result.slice(0,v.limit),currency:'ARS',criteria:'Importe bruto no cancelado con envío; orders incluye estados seleccionados, no equivale a cobros.'}};
      }),
    }),
    analyzeProductSales:tool({
      description:'Agrupa líneas de ventas históricas no canceladas por producto o categoría del snapshot; devuelve unidades, facturación de líneas sin envío y margen bruto sólo si todos los costos históricos están completos. No usa costos actuales para el pasado. Fechas ISO inclusivas. Máximo 1000 líneas por consulta; reducir período si excede.',
      inputSchema:productSales,
      execute:input=>run('Ventas por producto/categoría',productSales.parse(input).from+' a '+productSales.parse(input).to,async s=>{
        const v=productSales.parse(input);checkPeriod(v);
        const end=new Date(v.to+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);
        const {data,error,count}=await client.from('order_items')
          .select('product_name,category_name,quantity,total,total_cost_snapshot,cost_snapshot_status,orders!inner(created_at,status)',{count:'exact'})
          .gte('orders.created_at',v.from+'T00:00:00-03:00').lt('orders.created_at',end.toISOString().slice(0,10)+'T00:00:00-03:00')
          .neq('orders.status','cancelado').order('id').limit(1000).abortSignal(s);
        const rows=bounded(data,error,count,1000);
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
        return {value:{source:scope,from:v.from,to:v.to,totalGroups:result.length,rows:result.slice(0,v.limit),currency:'ARS',criteria:'Snapshot por nombre histórico, margen bruto de líneas sin envío ni gastos; no es ganancia neta.'}};
      }),
    }),
  };
}


export function renderBusinessEvidence(evidence:BusinessEvidence){
  return EVIDENCE_MARKER+'\n\n'+(evidence.length?evidence.map(e=>'- '+e.name+' — '+e.detail+' · '+(e.outcome==='completed'?'verificada':e.outcome==='error'?'no verificada':'interrumpida')+' ('+e.durationMs+' ms)'+(e.local?'\n\n'+e.local:'')).join('\n\n'):'- No se consultó información de Supabase en este turno.')+'\n\nEntorno: Supabase DEV.';
}

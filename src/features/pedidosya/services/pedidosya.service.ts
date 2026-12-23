import { combineFinance, financeRanges } from '../utils/pedidosya-finance.utils';
import type { ReportFilters } from '@/features/reportes/types/reporte.types';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type { Json } from '@/lib/supabase/database.types';
import type { ImportedRow, ImportResult, Report, Revision, SettlementInput, ProductMapping, OrderSort } from '../types/pedidosya.types';
type Result<T>={data:T|null;error:{message:string}|null};
function client(){return getSupabaseBrowserClient();}
function unwrap<T>(r:Result<T>):T {if(r.error)throw new Error(r.error.message);if(r.data===null)throw new Error('No se recibió respuesta del servidor.');return r.data;}
export async function getReport(from:string,to:string,search:string,status:string,page:number,sort:OrderSort={key:'ordered_on',descending:true},size=20){return unwrap(await client().rpc('admin_pedidosya_report_sorted',{p_from:from,p_to:to,p_search:search.trim(),p_status:status,p_page:page,p_sort:sort.key,p_desc:sort.descending,p_size:size})) as unknown as Report;}
export async function importOrders(filename:string,rows:ImportedRow[]){return unwrap(await client().rpc('admin_import_pedidosya',{p_filename:filename,p_rows:rows as Json})) as unknown as ImportResult;}
export async function linkOrder(id:string,code:string){const r=await client().rpc('admin_link_pedidosya',{p_id:id,p_code:code});if(r.error)throw new Error(r.error.message);}
export async function getImports(){return unwrap(await client().from('pedidosya_imports').select('id,filename,created_at,row_count,inserted,updated,skipped').order('created_at',{ascending:false}).limit(100));}
export async function getSettlements(from:string,to:string){return unwrap(await client().from('pedidosya_settlements').select('*').lte('period_start',to).gte('period_end',from).order('received_on',{ascending:false}).limit(500));}
export async function saveSettlement(input:SettlementInput){const r=await client().from('pedidosya_settlements').insert(input);if(r.error)throw new Error(r.error.message);}
export async function getRevisions(id:string){return unwrap(await client().from('pedidosya_order_revisions').select('id,created_at,previous_row,next_row').eq('order_id',id).order('created_at',{ascending:false}).limit(100)) as unknown as Revision[];}
export async function getProductMappings(){return unwrap(await client().from('pedidosya_product_mappings').select('*').order('external_name').limit(500));}
export async function saveProductMapping(input:Omit<ProductMapping,'id'>){const r=await client().from('pedidosya_product_mappings').upsert(input,{onConflict:'store,external_name'});if(r.error)throw new Error(r.error.message);}

export async function getReportRows(from:string,to:string,search:string,status:string,sort:OrderSort){
 const size=200,first=await getReport(from,to,search,status,1,sort,size);
 if(first.stats.total>10000)throw new Error('Acotá el período de exportación a 10.000 pedidos o menos.');
 const rows=[...first.rows];for(let page=2;page<=Math.ceil(first.stats.total/size);page++){const next=await getReport(from,to,search,status,page,sort,size);if(next.stats.total!==first.stats.total)throw new Error('Los pedidos cambiaron durante la exportación. Volvé a intentarlo.');rows.push(...next.rows);}
 if(rows.length!==first.stats.total||new Set(rows.map(r=>r.id)).size!==rows.length)throw new Error('Los pedidos cambiaron durante la exportación. Volvé a intentarlo.');
 return rows;
}

export async function getLatestImportedDate(){const r=await client().from('pedidosya_orders').select('ordered_on').order('ordered_on',{ascending:false}).limit(1).maybeSingle();if(r.error)throw new Error(r.error.message);return r.data?.ordered_on??null;}

/** Aggregates imported platform records only, without creating internal sales. */
export async function getPedidosYaFinance(filters: ReportFilters) {
 if ((filters.source && filters.source !== 'all' && filters.source !== 'pedidosya') ||
     !['all','pedidosya'].includes(filters.paymentMethod) || filters.deliveryMethod !== 'all' || filters.status === 'aceptado') {
   return combineFinance([], null);
 }
 const first = await client().from('pedidosya_orders').select('ordered_on').order('ordered_on',{ascending:true}).limit(1).maybeSingle();
 if(first.error)throw new Error(first.error.message);
 const firstDate=first.data?.ordered_on??null;
 if(!firstDate)return combineFinance([],null);
 const from=filters.allTime||filters.from<firstDate?firstDate:filters.from;
 const to=filters.allTime?await getLatestImportedDate():filters.to;
 if(!to || from>to)return combineFinance([],firstDate);
 const parts=[];
 const daily: import('../types/pedidosya.types').DailyMetric[]=[];
 for(const range of financeRanges(from,to)){
   const report=await getReport(range.from,range.to,filters.search,filters.status==='cancelado'?'cancelled':'all',1,{key:'ordered_on',descending:true},1);
   parts.push(report.stats);
   daily.push(...report.daily.filter(day=>day.delivered>0||day.cancelled>0));
 }
 return combineFinance(parts,firstDate,daily);
}

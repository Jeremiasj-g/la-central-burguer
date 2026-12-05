import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type { Json } from '@/lib/supabase/database.types';
import type { ImportedRow, ImportResult, Report, Revision, SettlementInput, ProductMapping } from '../types/pedidosya.types';
type Result<T>={data:T|null;error:{message:string}|null};
function client(){return getSupabaseBrowserClient();}
function unwrap<T>(r:Result<T>):T {if(r.error)throw new Error(r.error.message);if(r.data===null)throw new Error('No se recibió respuesta del servidor.');return r.data;}
export async function getReport(from:string,to:string,search:string,status:string,page:number){return unwrap(await client().rpc('admin_pedidosya_report',{p_from:from,p_to:to,p_search:search,p_status:status,p_page:page})) as unknown as Report;}
export async function importOrders(filename:string,rows:ImportedRow[]){return unwrap(await client().rpc('admin_import_pedidosya',{p_filename:filename,p_rows:rows as Json})) as unknown as ImportResult;}
export async function linkOrder(id:string,code:string){const r=await client().rpc('admin_link_pedidosya',{p_id:id,p_code:code});if(r.error)throw new Error(r.error.message);}
export async function getImports(){return unwrap(await client().from('pedidosya_imports').select('id,filename,created_at,row_count,inserted,updated,skipped').order('created_at',{ascending:false}).limit(100));}
export async function getSettlements(from:string,to:string){return unwrap(await client().from('pedidosya_settlements').select('*').lte('period_start',to).gte('period_end',from).order('received_on',{ascending:false}).limit(500));}
export async function saveSettlement(input:SettlementInput){const r=await client().from('pedidosya_settlements').insert(input);if(r.error)throw new Error(r.error.message);}
export async function getRevisions(id:string){return unwrap(await client().from('pedidosya_order_revisions').select('id,created_at,previous_row,next_row').eq('order_id',id).order('created_at',{ascending:false}).limit(100)) as unknown as Revision[];}
export async function getProductMappings(){return unwrap(await client().from('pedidosya_product_mappings').select('*').order('external_name').limit(500));}
export async function saveProductMapping(input:Omit<ProductMapping,'id'>){const r=await client().from('pedidosya_product_mappings').upsert(input,{onConflict:'store,external_name'});if(r.error)throw new Error(r.error.message);}

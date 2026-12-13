import {getSupabaseBrowserClient} from '@/lib/supabase/client';
export type HistoryStatus='pending'|'code_ready'|'blocked'|'verified'|'rejected'|'cancelled';
export type HistoryFilter='active'|'all'|HistoryStatus;
export type HistoryAction='generate'|'approve'|'reject'|'revoke';
export interface HistoryRequest {id:string;phone:string;status:HistoryStatus;createdAt:string;linkedCount:number;phoneMatches:boolean}
export interface AdminHistoryRequest extends HistoryRequest {userId:string;name:string;email:string|null;updatedAt:string;attempts:number;method:'code'|'manual'|null;note:string|null;availableOrders:number;otherAccountOrders:number;phoneReserved:boolean}
export interface AdminHistoryPage {rows:AdminHistoryRequest[];total:number;page:number;active:number}
export const historyStatusLabels:Record<HistoryStatus,string>={pending:'Pendiente',code_ready:'Código generado',blocked:'Bloqueada',verified:'Verificada',rejected:'Rechazada',cancelled:'Cancelada'};
function fail(error:{message:string}|null){if(error)throw new Error(error.message);}
function asRequest(value:unknown):HistoryRequest{if(!value||typeof value!=='object'||!('id' in value)||!('status' in value))throw new Error('No se pudo confirmar la solicitud.');return value as HistoryRequest;}
export async function getHistoryRequest():Promise<HistoryRequest|null>{
 const {data,error}=await getSupabaseBrowserClient().rpc('my_customer_history_request');fail(error);return data===null?null:asRequest(data);
}
export async function requestHistory(){const {data,error}=await getSupabaseBrowserClient().rpc('request_customer_history');fail(error);return asRequest(data);}
export async function cancelHistory(id:string){const {data,error}=await getSupabaseBrowserClient().rpc('cancel_customer_history_request',{p_id:id});fail(error);if(data!==true)throw new Error('La solicitud ya no está activa. Actualizá su estado.');}
export async function verifyHistory(id:string,code:string):Promise<{ok:boolean;request:HistoryRequest;remaining?:number}>{
 if(!/^[0-9]{6}$/.test(code))throw new Error('Ingresá los seis dígitos.');
 const {data,error}=await getSupabaseBrowserClient().rpc('verify_customer_history_code',{p_id:id,p_code:code});fail(error);
 const result=data as unknown as {ok:boolean;request:HistoryRequest;remaining?:number};
 if(!result||typeof result.ok!=='boolean')throw new Error('No se pudo comprobar el código.');
 return {...result,request:asRequest(result.request)};
}
export async function getAdminHistoryPage(status:HistoryFilter,search:string,page:number):Promise<AdminHistoryPage>{
 const {data,error}=await getSupabaseBrowserClient().rpc('admin_customer_history_requests',{p_status:status,p_search:search.trim(),p_page:page});fail(error);
 const result=data as unknown as AdminHistoryPage;if(!result||!Array.isArray(result.rows))throw new Error('No se pudieron cargar las solicitudes.');return result;
}
export async function adminHistoryAction(id:string,action:HistoryAction,note=''):Promise<{code?:string;request?:HistoryRequest}>{
 const {data,error}=await getSupabaseBrowserClient().rpc('admin_customer_history_action',{p_id:id,p_action:action,p_note:note.trim()});fail(error);
 if(action==='generate'){const r=data as unknown as {code:string};if(!r||!/^[0-9]{6}$/.test(r.code))throw new Error('No se pudo confirmar el código.');return {code:r.code};}
 return {request:asRequest(data)};
}
export function whatsappPhone(phone:string){return /^379[45][0-9]{6}$/.test(phone)?'549'+phone:null;}

import { createClient } from '@supabase/supabase-js';
import { env } from '@/lib/config/env';
import { KNOWLEDGE_DEV_URL } from '@/features/asistente/knowledge/knowledge-embedding-config';
import { businessToday, privateMetricsInputSchema, privateMetricsResultSchema } from '@/features/asistente/private/private-metrics.schema';
import type { Database } from '@/lib/supabase/database.types';

export const runtime='nodejs';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){
  if(process.env.NODE_ENV!=='development'||process.env.ASSISTANT_PRIVATE_METRICS_ENABLED!=='true'||
    env.supabaseUrl?.replace(/\/$/,'')!==KNOWLEDGE_DEV_URL||!env.supabasePublishableKey)
    return json({error:'Consultas privadas deshabilitadas. Requieren Supabase DEV y la activación local.'},503);
  const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if(!token)return json({error:'Iniciá sesión nuevamente.'},401);
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(10000)]);
  try{
    const db=createClient<Database>(env.supabaseUrl,env.supabasePublishableKey,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:authError}=await db.auth.getUser(token);
    if(authError||!user)return json({error:'Sesión inválida.'},401);
    const {data,error}=await db.rpc('get_current_access_context').abortSignal(signal);
    if(error||!data||typeof data!=='object'||Array.isArray(data)||data.active!==true||!Array.isArray(data.roles)||!data.roles.includes('admin'))return json({error:'Acceso denegado.'},403);
    if(Number(request.headers.get('content-length')||0)>2048)return json({error:'Consulta demasiado extensa.'},413);
    let body:unknown;
    try{const raw=await request.text();if(raw.length>2048)return json({error:'Consulta demasiado extensa.'},413);body=JSON.parse(raw);}
    catch{return json({error:'Consulta inválida.'},400);}
    const input=privateMetricsInputSchema.safeParse(body);
    if(!input.success||input.data.to>businessToday())return json({error:'Período o consulta inválidos.'},400);
    const v=input.data;
    const result=await db.rpc('assistant_private_metrics',{p_kind:v.kind,p_from:v.from,p_to:v.to,
      p_metric:v.kind==='ranking'?v.metric:null,p_limit:v.kind==='ranking'?v.limit:null}).abortSignal(signal);
    if(result.error)return json({error:'No se pudo consultar el reporte privado.'},result.error.code==='42501'?403:502);
    const parsed=privateMetricsResultSchema.safeParse(result.data);
    if(!parsed.success||parsed.data.kind!==v.kind||parsed.data.from!==v.from||parsed.data.to!==v.to||
      (v.kind==='ranking'&&(parsed.data.kind!=='ranking'||parsed.data.metric!==v.metric||parsed.data.limit!==v.limit)))
      return json({error:'No se pudo verificar el reporte.'},502);
    return json(parsed.data);
  }catch{return json({error:'No se pudo consultar el reporte privado.'},502);}
}

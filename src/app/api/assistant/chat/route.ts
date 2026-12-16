import { createClient } from '@supabase/supabase-js';
import { after } from 'next/server';
import { beginTurnSchema, contextSchema } from '@/features/asistente/schemas/assistant.schema';
import type { TurnStatus } from '@/features/asistente/types/assistant.types';
import { streamText, type ModelMessage, APICallError } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { env } from '@/lib/config/env';

export const runtime = 'nodejs';
export const maxDuration = 60;
const lastRequest = new Map<string,number>();
const failure = (error:string,status:number) => Response.json({error},{status,headers:{'Cache-Control':'no-store'}});

export async function POST(request:Request) {
  if(process.env.NODE_ENV!=='development'||process.env.ASSISTANT_AI_ENABLED!=='true') return failure('Gemini está deshabilitado. Activá el prototipo local en .env.local.',503);
  const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if(!token)return failure('Iniciá sesión nuevamente.',401);
  if(!env.supabaseUrl||!env.supabasePublishableKey)return failure('Autenticación no configurada.',503);
  const supabase=createClient(env.supabaseUrl,env.supabasePublishableKey,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await supabase.auth.getUser(token);
  if(authError||!user)return failure('Sesión inválida.',401);
  const {data:access,error:accessError}=await supabase.rpc('get_current_access_context');
  if(accessError||!access?.active||!Array.isArray(access.roles)||!access.roles.includes('admin'))return failure('Acceso denegado.',403);
  if(Number(request.headers.get('content-length')||0)>100000)return failure('Consulta demasiado extensa.',413);
  let body:unknown;
  try {const raw=await request.text();if(raw.length>100000)return failure('Consulta demasiado extensa.',413);body=JSON.parse(raw);}catch{return failure('Consulta inválida.',400);}
  const parsed=beginTurnSchema.safeParse(body);
  if(!parsed.success)return failure('Ingresá una consulta de prueba de hasta 3000 caracteres.',400);
  const key=process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const model=process.env.ASSISTANT_AI_MODEL||'gemini-3.5-flash-lite';
  if(!key||!/^gemini-[a-z0-9.-]+$/.test(model))return failure('Revisá la clave y el modelo de Gemini.',503);
  const now=Date.now();
  for(const [id,time] of lastRequest)if(now-time>60000)lastRequest.delete(id);
  if(now-(lastRequest.get(user.id)||0)<10000)return failure('Esperá unos segundos antes de otra consulta.',429);
  lastRequest.set(user.id,now);
  const v=parsed.data;
  const {data:history,error:beginError}=await supabase.rpc('assistant_begin_turn',{
    p_owner_id:user.id,p_conversation_id:v.conversationId,p_user_message_id:v.userMessageId,
    p_assistant_message_id:v.assistantMessageId,p_expected_tail:v.expectedTail,p_position:v.position,p_question:v.question,
  });
  if(beginError)return failure(beginError.code==='40001'||beginError.code==='23505'?'La conversación cambió o tiene una respuesta pendiente. Volvé a abrirla.':'No se pudo iniciar la conversación.',beginError.code==='42501'?403:beginError.code==='40001'||beginError.code==='23505'?409:502);
  const context=contextSchema.safeParse(history);
  const cancel=new AbortController();
  const signal=AbortSignal.any([request.signal,cancel.signal,AbortSignal.timeout(45000)]);
  const messages:ModelMessage[]=[];
  if(context.success)for(const turn of context.data)messages.push({role:'user',content:turn.question},{role:'assistant',content:turn.answer});
  messages.push({role:'user',content:v.question});
  const encoder=new TextEncoder();
  let disconnected=false;
  let completion:Promise<void>;
  const stream=new ReadableStream<Uint8Array>({
    start(controller){
      const emit=(data:unknown)=>{
        if(disconnected)return;
        try{controller.enqueue(encoder.encode('data: '+JSON.stringify(data)+'\n\n'));}
        catch{disconnected=true;cancel.abort();}
      };
      completion=(async()=>{
        let answer='',status:TurnStatus='error',errorMessage='No se pudo consultar Gemini.',finishReason='STOP';
        try{
          if(!context.success)throw new Error('Contexto inválido');
          const result=streamText({
            model:createGoogleGenerativeAI({apiKey:key})(model),
            system:'Sos Central Assistant, un prototipo de prueba en español. No tenés acceso a información comercial, documentación real ni herramientas. No inventes datos del negocio como si fueran reales. Usá ejemplos ficticios claramente identificados. Respondé con Markdown claro cuando ayude: títulos, listas, tablas y bloques de código. No incluyas HTML ni imágenes externas.',
            messages,maxOutputTokens:2048,maxRetries:0,abortSignal:signal,onError:()=>{},
          });
          for await(const value of result.fullStream){
            if(value.type==='text-delta'){answer+=value.text;emit({candidates:[{content:{parts:[{text:value.text}]}}]});}
            if(value.type==='error'){
              const code=APICallError.isInstance(value.error)?value.error.statusCode:undefined;
              errorMessage=code===429?'Cuota de Gemini agotada o límite alcanzado.':code===401||code===403?'Gemini rechazó la clave o el acceso al modelo.':code===404?'Modelo de Gemini no disponible.':'No se pudo consultar Gemini.';
              break;
            }
            if(value.type==='abort'){status='interrupted';errorMessage='Respuesta interrumpida o tiempo de espera agotado.';break;}
            if(value.type==='finish'){
              if((value.finishReason==='stop'||value.finishReason==='length')&&answer.trim()){
                status='completed';finishReason=value.finishReason==='length'?'MAX_TOKENS':'STOP';
              }else errorMessage='Gemini no pudo completar la respuesta.';
              break;
            }
          }
        }catch{errorMessage='La conexión con Gemini se interrumpió.';}
        if(signal.aborted&&status!=='completed'){status='interrupted';errorMessage='Respuesta interrumpida o tiempo de espera agotado.';}
        // La cancelación del navegador no cancela esta escritura independiente.
        const args={p_owner_id:user.id,p_conversation_id:v.conversationId,p_assistant_message_id:v.assistantMessageId,
          p_answer:answer,p_status:status,p_error:status==='completed'?null:errorMessage};
        let saved=false;
        for(let attempt=0;attempt<2&&!saved;attempt++){
          try{
            const {data,error}=await supabase.rpc('assistant_finish_turn',args).abortSignal(AbortSignal.timeout(5000));
            saved=!error&&data===true;
            if(error&&(error.code==='40001'||error.code==='42501'||error.code==='22023'))break;
          }catch{/* Reintento acotado e idempotente. */}
        }
        if(!saved){console.error('[assistant] No se confirmó el cierre del turno.');emit({error:{message:'No se pudo confirmar el guardado. Volvé a abrir la conversación.'}});}
        else if(status==='completed')emit({candidates:[{finishReason}]});
        else emit({error:{message:errorMessage}});
        if(!disconnected){try{controller.close();}catch{/* El lector ya se cerró. */}}
      })();
    },
    cancel(){disconnected=true;cancel.abort();return completion;},
  });
  after(async()=>{await completion;});
  return new Response(stream,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'}});
}

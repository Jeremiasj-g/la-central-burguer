import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { streamText, type ModelMessage, APICallError } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { env } from '@/lib/config/env';

export const runtime = 'nodejs';
const input = z.object({question:z.string().trim().min(1).max(3000), synthetic:z.literal(true), history:z.array(z.object({question:z.string().min(1).max(3000),answer:z.string().min(1).max(12000)}).strict()).max(6).default([])}).strict();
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
  const parsed=input.safeParse(body);
  if(!parsed.success)return failure('Ingresá una consulta de prueba de hasta 3000 caracteres.',400);
  const key=process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const model=process.env.ASSISTANT_AI_MODEL||'gemini-3.5-flash-lite';
  if(!key||!/^gemini-[a-z0-9.-]+$/.test(model))return failure('Revisá la clave y el modelo de Gemini.',503);
  const now=Date.now();
  for(const [id,time] of lastRequest)if(now-time>60000)lastRequest.delete(id);
  if(now-(lastRequest.get(user.id)||0)<10000)return failure('Esperá unos segundos antes de otra consulta.',429);
  lastRequest.set(user.id,now);
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(45000)]);
  const messages: ModelMessage[] = [];
  for (const turn of parsed.data.history) {
    messages.push({role:'user',content:turn.question},{role:'assistant',content:turn.answer});
  }
  messages.push({role:'user',content:parsed.data.question});
  try {
    const google = createGoogleGenerativeAI({apiKey:key});
    const result = streamText({
      model:google(model),
      system:'Sos Central Assistant, un prototipo de prueba en español. No tenés acceso a información comercial, documentación real ni herramientas. No inventes datos del negocio como si fueran reales. Usá ejemplos ficticios claramente identificados. Respondé con Markdown claro cuando ayude: títulos, listas, tablas y bloques de código. No incluyas HTML ni imágenes externas.',
      messages,
      maxOutputTokens:2048,
      maxRetries:0,
      abortSignal:signal,
      onError:()=>{},
    });
    const encoder=new TextEncoder();
    const iterator=result.fullStream[Symbol.asyncIterator]();
    const encode=(data:unknown)=>encoder.encode('data: '+JSON.stringify(data)+'\n\n');
    const stream=new ReadableStream<Uint8Array>({
      async pull(controller){
        try{
          while(true){
            const {value,done}=await iterator.next();
            if(done){controller.close();return;}
            if(value.type==='text-delta'){
              controller.enqueue(encode({candidates:[{content:{parts:[{text:value.text}]}}]}));
              return;
            }
            if(value.type==='error'){
              const error=value.error;
              const status=APICallError.isInstance(error)?error.statusCode:undefined;
              const message=status===429?'Cuota de Gemini agotada o límite alcanzado.':status===401||status===403?'Gemini rechazó la clave o el acceso al modelo.':status===404?'Modelo de Gemini no disponible.':'No se pudo consultar Gemini.';
              controller.enqueue(encode({error:{message}}));controller.close();await iterator.return?.();return;
            }
            if(value.type==='abort'){
              controller.enqueue(encode({error:{message:'Respuesta interrumpida o tiempo de espera agotado.'}}));controller.close();await iterator.return?.();return;
            }
            if(value.type==='finish'){
              const reason=value.finishReason;
              if(reason!=='stop'&&reason!=='length'){
                controller.enqueue(encode({error:{message:'Gemini no pudo completar la respuesta.'}}));
              }else{
                controller.enqueue(encode({candidates:[{finishReason:reason==='length'?'MAX_TOKENS':'STOP'}]}));
              }
              controller.close();await iterator.return?.();return;
            }
          }
        }catch{
          controller.enqueue(encode({error:{message:'La conexión con Gemini se interrumpió.'}}));controller.close();
        }
      },
      async cancel(){await iterator.return?.();}
    });
    return new Response(stream,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'}});
  }catch{return failure('No se pudo conectar con Gemini o se agotó el tiempo.',502);}
}

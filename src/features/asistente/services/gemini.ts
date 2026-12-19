import { getSupabaseBrowserClient } from '@/lib/supabase/client';

import type { BeginTurnInput } from '../types/assistant.types';
import { parseVisualizationEnvelope, type VisualizationEnvelope } from '../visualizations/visualization.schema';

export class GeminiRequestError extends Error {}

export async function streamGemini(turn:BeginTurnInput, signal:AbortSignal, onText:(text:string)=>void, expectedOwner:string,privateRequest=false,businessAgent=false,syntheticAgent=false) {
  const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
  if(!session||(expectedOwner&&session.user.id!==expectedOwner))throw new GeminiRequestError('Iniciá sesión nuevamente.');
  const response=await fetch('/api/assistant/chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({...turn,synthetic:!privateRequest,...(businessAgent?{agent:true}:syntheticAgent?{syntheticAgent:true}:{})}),signal});
  if(!response.ok){
    const data=await response.json().catch(()=>null);
    const message=data?.error||'No se pudo consultar Gemini.';
    if(response.status===502||!data)throw new Error(message);
    throw new GeminiRequestError(message);
  }
  if(!response.body)throw new Error('No se recibió una respuesta.');
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let buffer='',received=false,finished=false;
  let visualizations:VisualizationEnvelope|null=null,visualEventSeen=false;
  function processEvent(event:string) {
    const raw=event.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');
    if(!raw||raw==='[DONE]')return;
    const data=JSON.parse(raw);
    if(data.error)throw new Error(typeof data.error.message==='string'?data.error.message:'Gemini interrumpió la respuesta.');
    if(Object.hasOwn(data,'visualizations')){
      if(syntheticAgent&&!businessAgent&&!privateRequest&&!finished&&!visualEventSeen){
        visualizations=parseVisualizationEnvelope(data.visualizations);
      }else visualizations=null;
      visualEventSeen=true;
    }
    const candidate=data.candidates?.[0];
    for(const part of candidate?.content?.parts??[]) {
      if(typeof part.text==='string'&&!part.thought){received=true;onText(part.text);}
    }
    if(candidate?.finishReason){
      if(!['STOP','MAX_TOKENS'].includes(candidate.finishReason))throw new Error('Gemini no pudo completar la respuesta.');
      finished=true;
    }
  }
  try{
    while(true){
      const {value,done}=await reader.read();
      buffer+=decoder.decode(value,{stream:!done});
      const events=buffer.split(/\r?\n\r?\n/);
      buffer=events.pop()??'';
      for(const event of events)processEvent(event);
      if(done){if(buffer.trim())processEvent(buffer);break;}
    }
    if(!finished)throw new Error('La respuesta terminó antes de completarse.');
    if(!received)throw new Error('Gemini no devolvió texto.');
    return visualizations;
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}

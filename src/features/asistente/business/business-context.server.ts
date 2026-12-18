import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { contextSchema } from '../schemas/assistant.schema';
import { EVIDENCE_MARKER, isBusinessAudit } from './business-origin';

/** Only prior confirmed agent turns; never replay the local customer-name appendix. */
export async function loadBusinessContext(client:SupabaseClient, conversationId:string, position:number, signal:AbortSignal){
  const {data,error}=await client.from('assistant_messages').select('position,role,parts,status,metadata,knowledge_sources,tool_invocations')
    .eq('conversation_id',conversationId).lt('position',position).order('position',{ascending:false}).limit(12).abortSignal(signal);
  if(error||!data)throw Error('Context unavailable');
  const turns:{question:string;answer:string}[]=[];
  const read=(parts:unknown)=>Array.isArray(parts)?parts.filter(p=>p?.type==='text'&&typeof p.text==='string').map(p=>p.text).join(''):'';
  for(let i=0;i+1<data.length;i+=2){
    const a=data[i],u=data[i+1];
    const answer=read(a.parts);
    const marker=answer.lastIndexOf(EVIDENCE_MARKER);
    if(a.role!=='assistant'||u.role!=='user'||a.position!==u.position+1||a.status!=='completed'||u.status!=='completed'
      ||!a.metadata?.diagnostics||!isBusinessAudit(a.tool_invocations)||!Array.isArray(a.knowledge_sources)||marker<0)break;
    turns.unshift({question:read(u.parts).slice(0,3000),answer:answer.slice(0,marker).slice(0,12000)});
  }
  return contextSchema.parse(turns);
}

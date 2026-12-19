import { isBusinessAudit, isSyntheticAgentAudit } from '../business/business-origin';
import { knowledgeSourcesSchema } from '../knowledge/knowledge-source.schema';
import type { Json } from '@/lib/supabase/database.types';
import type { AssistantChat, Conversation, ConversationRow, MessageRow, PreviousTurn } from '../types/assistant.types';

export function mapConversation(row:Pick<ConversationRow,'id'|'title'|'updated_at'|'pinned'|'archived_at'>&{private_only?:boolean}):Conversation {
  return {id:row.id,title:row.title,updatedAt:row.updated_at,pinned:row.pinned,archivedAt:row.archived_at,...(row.private_only?{privateOnly:true}:{})};
}

const argentinaDay = (date:Date) => new Intl.DateTimeFormat('en-CA',{
  timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'
}).formatToParts(date).filter(part=>part.type!=='literal').map(part=>[part.type,part.value]);

function dayNumber(date:Date) {
  const parts=Object.fromEntries(argentinaDay(date));
  return Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day))/86400000;
}
export function conversationGroup(updatedAt:string,now=new Date()):string {
  const elapsed=dayNumber(now)-dayNumber(new Date(updatedAt));
  return elapsed<=0?'Hoy':elapsed===1?'Ayer':elapsed<=7?'Últimos 7 días':'Anteriores';
}
function readText(parts:Json):string {
  if(!Array.isArray(parts))throw new Error('El contenido de la conversación no es válido.');
  return parts.map(part=> {
    if(!part||typeof part!=='object'||Array.isArray(part)||part.type!=='text'||typeof part.text!=='string')
      throw new Error('Esta conversación contiene un formato todavía no compatible.');
    return part.text;
  }).join('');
}
function readError(row:MessageRow):string|undefined {
  if(row.status==='completed')return undefined;
  const metadata=row.metadata;
  if(metadata&&typeof metadata==='object'&&!Array.isArray(metadata)&&typeof metadata.error==='string')return metadata.error;
  return row.status==='pending'?'Respuesta pendiente. Volvé a abrir el chat; si sigue pendiente después de 90 segundos, podés regenerarla.':row.status==='interrupted'?'Respuesta detenida.':'No se pudo generar la respuesta.';
}

export function mapConversationChat(conversation:Conversation,rows:MessageRow[]):AssistantChat {
  const turns:PreviousTurn[]=[];
  for(let i=0;i<rows.length;i+=2) {
    const question=rows[i], answer=rows[i+1];
    if(question.conversation_id!==conversation.id||question.role!=='user'||question.position!==i||
      !answer||answer.conversation_id!==conversation.id||answer.role!=='assistant'||answer.position!==i+1)
      throw new Error('El historial tiene mensajes incompletos o desordenados.');
    const sources=knowledgeSourcesSchema.safeParse(answer.knowledge_sources);
    const answerText=readText(answer.parts);
    const business=conversation.privateOnly&&isBusinessAudit(answer.tool_invocations);
    const origin=business?'business':!conversation.privateOnly&&isSyntheticAgentAudit(answer.tool_invocations)?'synthetic-agent':answer.metadata&&typeof answer.metadata==='object'&&!Array.isArray(answer.metadata)&&answer.metadata.origin==='private'?'private':undefined;
    turns.push({assistantMessageId:answer.id,...(origin?{origin}:{}),question:readText(question.parts),answer:answerText,error:readError(answer),
      ...((!origin||origin==='synthetic-agent')&&answer.status==='completed'&&sources.success?{knowledgeSources:sources.data}:{})});
  }
  const last=turns.pop();
  if(!last)throw new Error('Esta conversación todavía no tiene mensajes.');
  const {assistantMessageId,...lastTurn}=last;
  return {id:conversation.id,title:conversation.title,group:conversationGroup(conversation.updatedAt),real:true,archivedAt:conversation.archivedAt,...(conversation.privateOnly?{privateOnly:true}:{}),
    previous:turns,tailId:assistantMessageId,pending:rows[rows.length-1].status==='pending',...lastTurn};
}

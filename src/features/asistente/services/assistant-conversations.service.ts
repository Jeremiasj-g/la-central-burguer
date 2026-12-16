import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { mapConversation, mapConversationChat } from '../mappers/assistant.mapper';
import { conversationRpcSchema, saveTurnSchema, titleSchema } from '../schemas/assistant.schema';
import type { Conversation, MessageRow, SaveTurnInput } from '../types/assistant.types';

export const HISTORY_PAGE_SIZE=50;
const messagePageSize=200;

function persistenceError(action:string,error:{code?:string}) {
  if(error.code==='40001'||error.code==='23505')return new Error('La conversación cambió. Volvé a abrirla antes de continuar.');
  if(error.code==='42501'||error.code==='PGRST301')return new Error('No tenés permisos para acceder al historial. Revisá tu sesión.');
  return new Error(action);
}

export async function listConversations(ownerId:string,offset=0,signal?:AbortSignal):Promise<{items:Conversation[];hasMore:boolean}> {
  let query=getSupabaseBrowserClient().from('assistant_conversations').select('*').eq('owner_id',ownerId).is('archived_at',null)
    .order('pinned',{ascending:false}).order('updated_at',{ascending:false}).order('id',{ascending:false})
    .range(offset,offset+HISTORY_PAGE_SIZE);
  if(signal)query=query.abortSignal(signal);
  const {data,error}=await query;
  if(error)throw persistenceError('No se pudo cargar el historial.',error);
  return {items:data.slice(0,HISTORY_PAGE_SIZE).map(mapConversation),hasMore:data.length>HISTORY_PAGE_SIZE};
}

export async function loadConversation(ownerId:string,id:string,signal:AbortSignal) {
  const client=getSupabaseBrowserClient();
  const {data:conversation,error}=await client.from('assistant_conversations').select('*').eq('id',id).eq('owner_id',ownerId).is('archived_at',null).abortSignal(signal).maybeSingle();
  if(error||!conversation)throw persistenceError('No se pudo abrir la conversación.',error??{});
  const rows:MessageRow[]=[];
  // Leer páginas ordenadas; nunca presentar un historial truncado como completo.
  for(let offset=0; ;offset+=messagePageSize) {
    const {data,error:messageError}=await client.from('assistant_messages').select('*')
      .eq('conversation_id',id).order('position').range(offset,offset+messagePageSize-1).abortSignal(signal);
    if(messageError)throw persistenceError('No se pudieron cargar los mensajes.',messageError);
    rows.push(...data);
    if(data.length<messagePageSize)break;
    if(rows.length>=2000)throw new Error('La conversación es demasiado extensa. Abrí un nuevo chat.');
  }
  const {data:current,error:checkError}=await client.from('assistant_conversations').select('updated_at').eq('id',id).abortSignal(signal).maybeSingle();
  if(checkError||current?.updated_at!==conversation.updated_at)throw new Error('La conversación cambió mientras se cargaba. Volvé a abrirla.');
  return mapConversationChat(mapConversation(conversation),rows);
}

export async function saveTurn(ownerId:string,input:SaveTurnInput):Promise<Conversation> {
  const parsed=saveTurnSchema.safeParse(input);
  if(!parsed.success)throw new Error('No se pudo guardar: el turno no tiene un formato válido.');
  const v=parsed.data;
  const {data,error}=await getSupabaseBrowserClient().rpc('assistant_save_turn',{
    p_owner_id:ownerId,p_conversation_id:v.conversationId,p_user_message_id:v.userMessageId,p_assistant_message_id:v.assistantMessageId,
    p_expected_tail:v.expectedTail,p_position:v.position,p_question:v.question,p_answer:v.answer,p_status:v.status,p_error:v.error??null,
  });
  if(error)throw persistenceError('No se pudo guardar la conversación. Reintentá el guardado.',error);
  const row=conversationRpcSchema.safeParse(data);
  if(!row.success)throw new Error('No se pudo confirmar el guardado. Reintentá el guardado.');
  return mapConversation(row.data);
}
export async function renameConversation(id:string,title:string):Promise<Conversation> {
  const parsed=titleSchema.safeParse(title);
  if(!parsed.success)throw new Error('Ingresá un título de hasta 160 caracteres.');
  const {data,error}=await getSupabaseBrowserClient().from('assistant_conversations').update({title:parsed.data})
    .eq('id',id).select('*').maybeSingle();
  if(error||!data)throw persistenceError('No se pudo renombrar la conversación.',error??{});
  return mapConversation(data);
}
export async function deleteConversation(id:string):Promise<void> {
  const {data,error}=await getSupabaseBrowserClient().from('assistant_conversations').delete().eq('id',id).select('id').maybeSingle();
  if(error||!data)throw persistenceError('No se pudo eliminar la conversación.',error??{});
}

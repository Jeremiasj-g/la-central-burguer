import type { AssistantChat, BeginTurnInput, PreviousTurn } from '../types/assistant.types';
import type { VisualizationEnvelope } from './visualization.schema';

type Entry={conversationId:string;question:string;answer:string;envelope:VisualizationEnvelope};
export type VisualizationSession=Readonly<Record<string,Entry>>;
type Received={answer:string;envelope:VisualizationEnvelope};

export function visualizationsForTurn(session:VisualizationSession,conversationId:string,messageId:string|undefined,turn:PreviousTurn):VisualizationEnvelope|undefined {
  const entry=messageId&&Object.hasOwn(session,messageId)?session[messageId]:undefined;
  if(turn.origin!=='synthetic-agent'||turn.error||entry?.conversationId!==conversationId||entry.question!==turn.question||entry.answer!==turn.answer)return undefined;
  return entry.envelope;
}

/** Conserva sólo resultados del hilo activo y de mensajes confirmados; nunca sobreescribe historial. */
export function reconcileVisualizations(session:VisualizationSession,loaded:AssistantChat,turn:BeginTurnInput,received?:Received):VisualizationSession {
  const next:Record<string,Entry>={};
  if(loaded.id!==turn.conversationId||loaded.privateOnly||loaded.tailId!==turn.assistantMessageId||loaded.pending)return next;
  for(const previous of loaded.previous??[]){
    const id=previous.assistantMessageId;
    if(id&&visualizationsForTurn(session,loaded.id,id,previous))next[id]=session[id];
  }
  if(received&&loaded.origin==='synthetic-agent'&&!loaded.error&&loaded.question===turn.question&&loaded.answer===received.answer){
    next[turn.assistantMessageId]={conversationId:loaded.id,question:loaded.question,answer:loaded.answer,envelope:received.envelope};
  }
  // Sesión temporal acotada; el historial completo llegará con la persistencia 6.6.
  return Object.fromEntries(Object.entries(next).slice(-20));
}

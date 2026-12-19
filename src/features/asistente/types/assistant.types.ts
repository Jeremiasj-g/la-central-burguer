import type { Database } from '@/lib/supabase/database.types';
import type { KnowledgeSource } from '../knowledge/knowledge.types';
import type { DemoChat } from '../demo';

export type ConversationRow = Database['public']['Tables']['assistant_conversations']['Row'];
export type MessageRow = Database['public']['Tables']['assistant_messages']['Row'];
export type TurnStatus = 'completed' | 'interrupted' | 'error';
export type PreviousTurn = {assistantMessageId?:string;question:string;answer:string;error?:string;origin?:'private'|'business'|'synthetic-agent';knowledgeSources?:readonly KnowledgeSource[]};

export interface Conversation {
  id: string;
  title: string;
  updatedAt: string;
  pinned: boolean;
  archivedAt: string | null;
  privateOnly?:boolean;
}
export type AssistantChat = DemoChat & {
  real?:boolean;
  privateOnly?:boolean;
  origin?:'private'|'business'|'synthetic-agent';
  archivedAt?:string|null;
  previous?:PreviousTurn[];
  error?:string;
  knowledgeSources?:readonly KnowledgeSource[];
  tailId?:string;
  pending?:boolean;
};
export interface SaveTurnInput {
  conversationId:string;
  userMessageId:string;
  assistantMessageId:string;
  expectedTail:string|null;
  position:number;
  question:string;
  answer:string;
  status:TurnStatus;
  error?:string;
}

export type BeginTurnInput = Omit<SaveTurnInput,"answer"|"status"|"error">;

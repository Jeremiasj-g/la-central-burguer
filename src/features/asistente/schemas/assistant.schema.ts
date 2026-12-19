import { z } from 'zod';

export const titleSchema=z.string().trim().min(1).max(160);
export const conversationRpcSchema=z.object({
  id:z.string().uuid(),title:titleSchema,updated_at:z.string().datetime({offset:true}),
  pinned:z.boolean(),archived_at:z.string().nullable(),
  owner_id:z.string().uuid(),created_at:z.string(),model:z.string().nullable(),
});
export const saveTurnSchema=z.object({
  conversationId:z.string().uuid(),userMessageId:z.string().uuid(),assistantMessageId:z.string().uuid(),
  expectedTail:z.string().uuid().nullable(),position:z.number().int().min(0).max(2147483645).refine(n=>n%2===0),
  question:z.string().trim().min(1).max(3000),
  answer:z.string().refine(value=>new TextEncoder().encode(value).length<=240000),
  status:z.enum(['completed','interrupted','error']),error:z.string().trim().min(1).max(500).optional(),
}).refine(value=>value.userMessageId!==value.assistantMessageId&&
  (value.status==='completed'?!!value.answer.trim()&&!value.error:!!value.error));

export const beginTurnSchema=z.object({
  conversationId:z.string().uuid(),userMessageId:z.string().uuid(),assistantMessageId:z.string().uuid(),
  expectedTail:z.string().uuid().nullable(),position:z.number().int().min(0).max(1998).refine(n=>n%2===0),
  question:z.string().trim().min(1).max(3000),synthetic:z.boolean(),agent:z.literal(true).optional(),syntheticAgent:z.literal(true).optional(),
}).strict().refine(value=>value.userMessageId!==value.assistantMessageId&&!(value.agent&&value.syntheticAgent));
export const contextSchema=z.array(z.object({question:z.string().min(1).max(3000),answer:z.string().min(1).max(12000)}).strict()).max(6);

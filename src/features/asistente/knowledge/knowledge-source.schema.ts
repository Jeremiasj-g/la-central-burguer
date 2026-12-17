import { z } from 'zod';

const knowledgeSourceSchema = z.object({
  id:z.string().regex(/^demo-[a-z]+-[0-9]{2}$/),
  title:z.string().min(1).max(160),
  version:z.number().int().min(1).max(100000),
  classification:z.literal('synthetic'),
  source:z.string().min(1).max(160),
  content:z.string().min(1).max(600),
}).strict();

export const knowledgeSourcesSchema = z.array(knowledgeSourceSchema).max(3)
  .refine(sources=>new Set(sources.map(source=>source.id)).size===sources.length);

import 'server-only';
import { embed } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { SupabaseClient } from '@supabase/supabase-js';
import { syntheticCorpus } from './synthetic-corpus.server';
import { retrieveSyntheticKnowledge } from './knowledge-retrieval.server';
import { prepareKnowledge } from './knowledge-context.server';
import { EMBEDDING_DIMENSION, EMBEDDING_MODEL, SEMANTIC_MIN_SIMILARITY, validEmbedding } from './knowledge-embedding-config';
import type { SyntheticKnowledgeFragment } from './knowledge.types';

type Candidate = { id: string; version: number; score: number };
const keyOf = (id: string, version: number) => id + ':' + version;
const approved = new Map<string, SyntheticKnowledgeFragment>(syntheticCorpus.map(f => [keyOf(f.id,f.version), f]));

/** RRF ponderado: evita mezclar escalas de similitud y ranking textual. */
export function fuseKnowledge(channels: readonly { candidates: readonly Candidate[]; weight: number }[]): SyntheticKnowledgeFragment[] {
  const scores = new Map<string, number>();
  for (const { candidates, weight } of channels) {
    const seen = new Set<string>();
    let rank = 0;
    for (const item of candidates) {
      if (!item || typeof item.id !== 'string' || !Number.isInteger(item.version) || !Number.isFinite(item.score) || item.score <= 0) continue;
      const key = keyOf(item.id,item.version);
      if (!approved.has(key) || seen.has(key)) continue;
      seen.add(key);
      rank++;
      scores.set(key,(scores.get(key) ?? 0) + weight / (60 + rank));
    }
  }
  return [...scores].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0],'en'))
    .slice(0,3).map(([key]) => approved.get(key)!);
}

function candidates(value: unknown): Candidate[] {
  return Array.isArray(value) ? value.filter((x): x is Candidate =>
    !!x && typeof x.id === 'string' && Number.isInteger(x.version) && Number.isFinite(x.score)) : [];
}

/** Sólo invocar después de autorización y validación del turno. Nunca recuperar texto externo. */
export async function prepareHybridKnowledge(question: string, db: SupabaseClient, apiKey: string, requestSignal: AbortSignal) {
  const lexical = retrieveSyntheticKnowledge(question).map(({fragment,score})=>({id:fragment.id,version:fragment.version,score}));
  const channels = [{candidates:lexical,weight:2}];
  const signal = AbortSignal.any([requestSignal,AbortSignal.timeout(5000)]);
  let mode = 'lexical';
  let embeddingTokens: number | undefined;
  const started = Date.now();
  try {
    const {data,error} = await db.rpc('assistant_knowledge_search_text',{p_query:question}).abortSignal(signal);
    if (error || !data || !Array.isArray(data.matches)) throw new Error('fts_unavailable');
    const lexicalKeys = new Set(lexical.map(x=>keyOf(x.id,x.version)));
    // FTS OR es deliberadamente amplio: una coincidencia débil no incorpora una fuente nueva.
    const fts = candidates(data.matches).filter(x=>lexicalKeys.has(keyOf(x.id,x.version)) || x.score>=0.4);
    channels.push({candidates:fts,weight:1});
    mode = 'fts';
    if (data.indexed_count === syntheticCorpus.length && data.document_count === syntheticCorpus.length && !signal.aborted) {
      const result = await embed({
        model:createGoogleGenerativeAI({apiKey}).embeddingModel(EMBEDDING_MODEL),
        value:question, providerOptions:{google:{outputDimensionality:EMBEDDING_DIMENSION,taskType:'RETRIEVAL_QUERY'}},
        maxRetries:0,abortSignal:signal,
      });
      embeddingTokens = result.usage.tokens;
      if (!validEmbedding(result.embedding)) throw new Error('embedding_invalid');
      const {data:vector,error:vectorError} = await db.rpc('assistant_knowledge_search_vector',{
        p_embedding:JSON.stringify(result.embedding),p_min_similarity:SEMANTIC_MIN_SIMILARITY,
      }).abortSignal(signal);
      if (vectorError || !Array.isArray(vector)) throw new Error('vector_unavailable');
      const supportedKeys = new Set([...lexical,...fts].map(x=>keyOf(x.id,x.version)));
      // Mayor exigencia para evidencia puramente semántica; umbral inicial por calibrar.
      channels.push({candidates:candidates(vector).filter(x=>x.score>=(supportedKeys.has(keyOf(x.id,x.version))?SEMANTIC_MIN_SIMILARITY:0.75)),weight:1});
      mode = 'hybrid';
    }
  } catch { /* Degradación segura: conservar los canales ya confirmados. */ }
  const fragments = fuseKnowledge(channels);
  console.info('[assistant.retrieval]',JSON.stringify({mode,sourceCount:fragments.length,durationMs:Date.now()-started,embeddingTokens}));
  return {...prepareKnowledge(question, fragments), retrievalMode:mode};
}

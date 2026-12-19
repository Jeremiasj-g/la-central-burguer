import 'server-only';
import { embed } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { SupabaseClient } from '@supabase/supabase-js';
import { syntheticCorpus } from './synthetic-corpus.server';
import { retrieveSyntheticKnowledge } from './knowledge-retrieval.server';
import { prepareKnowledge } from './knowledge-context.server';
import { EMBEDDING_DIMENSION, EMBEDDING_MODEL, SEMANTIC_MIN_SIMILARITY, validEmbedding, normalizeEmbeddingTokens } from './knowledge-embedding-config';
import type { SyntheticKnowledgeFragment } from './knowledge.types';

export type Candidate = { id: string; version: number; score: number };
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

/** Las únicas identidades admisibles son las versiones del corpus revisado. */
function candidates(value: unknown): Candidate[] {
  return Array.isArray(value) ? value.filter((x): x is Candidate =>
    !!x && typeof x.id === 'string' && Number.isInteger(x.version) && Number.isFinite(x.score)
    && approved.has(keyOf(x.id,x.version))).map(({id,version,score})=>({id,version,score})) : [];
}

export type RetrievalCandidates = { lexical: Candidate[]; fts: Candidate[]; vector: Candidate[] };
/** sem70: piloto sintético calibrado con 18 casos exploratorios y 34 de regresión. */
export const DEFAULT_THRESHOLDS = { fts:0.4, supported:SEMANTIC_MIN_SIMILARITY, semantic:0.70 } as const;
export type RetrievalThresholds = { fts:number; supported:number; semantic:number; semanticTopOnly?:boolean; minLead?:number };

/** Usado por el flujo real y la evaluación offline sobre exactamente los mismos candidatos. */
export function selectKnowledge(raw: RetrievalCandidates, thresholds: RetrievalThresholds = DEFAULT_THRESHOLDS) {
  const lexical = candidates(raw.lexical);
  const lexicalKeys = new Set(lexical.map(x=>keyOf(x.id,x.version)));
  const fts = candidates(raw.fts).map(x=>{
    const threshold = lexicalKeys.has(keyOf(x.id,x.version)) ? 0 : thresholds.fts;
    return {...x,threshold,accepted:x.score>0 && x.score>=threshold};
  });
  const supportedKeys = new Set([...lexical,...fts.filter(x=>x.accepted)].map(x=>keyOf(x.id,x.version)));
  const rankedVector = candidates(raw.vector);
  const lead = rankedVector.length>1 ? rankedVector[0].score-rankedVector[1].score : undefined;
  const vector = rankedVector.map((x,index)=>{
    const supported = supportedKeys.has(keyOf(x.id,x.version));
    const threshold = supported?thresholds.supported:thresholds.semantic;
    const rankAllowed = supported || !thresholds.semanticTopOnly || (index===0 && (thresholds.minLead===undefined || (lead!==undefined && lead>=thresholds.minLead)));
    const aboveThreshold = x.score>0 && x.score>=threshold;
    return {...x,threshold,accepted:aboveThreshold && rankAllowed,
      rejection:!aboveThreshold?'below_threshold':!rankAllowed?'semantic_rank_gate':null};
  });
  const fragments = fuseKnowledge([{candidates:lexical,weight:2},
    {candidates:fts.filter(x=>x.accepted),weight:1},{candidates:vector.filter(x=>x.accepted),weight:1}]);
  const selected = new Set(fragments.map(x=>keyOf(x.id,x.version)));
  const explain = (x: Candidate & {threshold:number;accepted:boolean;rejection?:string|null})=>({...x,
    decision:!x.accepted?(x.rejection??'below_threshold'):selected.has(keyOf(x.id,x.version))?'selected':'outside_top3'});
  return {fragments, diagnostics:{lexical:lexical.map(x=>({...x,selected:selected.has(keyOf(x.id,x.version))})),
    fts:fts.map(explain),vector:vector.map(explain),selected:fragments.map(x=>x.id)}};
}

/** Sólo invocar después de autorización y validación del turno. Nunca recuperar texto externo. */
export async function prepareHybridKnowledge(question: string, db: SupabaseClient, apiKey: string, requestSignal: AbortSignal) {
  const raw: RetrievalCandidates = {lexical:retrieveSyntheticKnowledge(question).map(({fragment,score})=>({id:fragment.id,version:fragment.version,score})),fts:[],vector:[]};
  const signal = AbortSignal.any([requestSignal,AbortSignal.timeout(5000)]);
  let mode = 'lexical';
  let embeddingTokens: number | null = null;
  let stage = 'fts';
  let fallbackReason: string | null = null;
  const started = Date.now();
  try {
    const {data,error} = await db.rpc('assistant_knowledge_search_text',{p_query:question}).abortSignal(signal);
    if (error || !data || !Array.isArray(data.matches)) throw new Error('fts_unavailable');
    raw.fts = candidates(data.matches);
    mode = 'fts';
    if (data.indexed_count === syntheticCorpus.length && data.document_count === syntheticCorpus.length && !signal.aborted) {
      stage = 'embedding';
      const result = await embed({
        model:createGoogleGenerativeAI({apiKey}).embeddingModel(EMBEDDING_MODEL),
        value:question, providerOptions:{google:{outputDimensionality:EMBEDDING_DIMENSION,taskType:'RETRIEVAL_QUERY'}},
        maxRetries:0,abortSignal:signal,
      });
      embeddingTokens = normalizeEmbeddingTokens(result.usage?.tokens);
      if (!validEmbedding(result.embedding)) { stage = 'embedding_invalid'; throw new Error('embedding_invalid'); }
      stage = 'vector';
      const {data:vector,error:vectorError} = await db.rpc('assistant_knowledge_vector_candidates',{
        p_embedding:JSON.stringify(result.embedding),
      }).abortSignal(signal);
      if (vectorError || !Array.isArray(vector)) throw new Error('vector_unavailable');
      raw.vector = candidates(vector);
      mode = 'hybrid';
    } else fallbackReason = signal.aborted?'timeout_or_abort':'index_incomplete';
  } catch {
    // No registrar errores crudos, prompts, vectores, tokens de sesión ni claves.
    fallbackReason = signal.aborted?'timeout_or_abort':stage+'_unavailable';
  }
  const {fragments,diagnostics} = selectKnowledge(raw);
  console.info('[assistant.retrieval]',JSON.stringify({mode,sourceCount:fragments.length,durationMs:Date.now()-started,embeddingTokens,fallbackReason}));
  console.info('[assistant.retrieval.scores]',JSON.stringify(diagnostics));
  return {...prepareKnowledge(question, fragments), retrievalMode:mode, retrievalCandidates:raw};
}

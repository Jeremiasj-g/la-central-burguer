import 'server-only';
import { syntheticCorpus } from './synthetic-corpus.server';
import type { KnowledgeMatch } from './knowledge.types';

const MAX_QUERY_LENGTH = 3000;
const MAX_RESULTS = 3;

function tokenize(value: string): Set<string> {
  const normalized = value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return new Set(normalized.match(/[a-z0-9]+/g) ?? []);
}

/**
 * Recuperación lexical acotada y determinista del corpus exclusivamente sintético.
 * Sólo coinciden términos completos del vocabulario curado; una consulta sin
 * evidencia devuelve []. No hay acceso a datos del negocio ni al proveedor de IA.
 */
export function retrieveSyntheticKnowledge(question: string): readonly KnowledgeMatch[] {
  if (typeof question !== 'string' || question.length > MAX_QUERY_LENGTH || !question.trim()) return [];
  const terms = tokenize(question);
  return syntheticCorpus.flatMap(fragment => {
    const keywords = new Set(fragment.keywords.flatMap(keyword => [...tokenize(keyword)]));
    const titleWords = tokenize(fragment.title);
    let score = 0;
    for (const word of keywords) {
      if (terms.has(word)) score += titleWords.has(word) ? 2 : 1;
    }
    return score > 0 ? [{ fragment, score }] : [];
  }).sort((a, b) => b.score - a.score || a.fragment.id.localeCompare(b.fragment.id, 'en'))
    .slice(0, MAX_RESULTS);
}

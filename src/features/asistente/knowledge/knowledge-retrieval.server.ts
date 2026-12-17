import 'server-only';
import { syntheticCorpus } from './synthetic-corpus.server';
import type { KnowledgeMatch } from './knowledge.types';

const MAX_QUERY_LENGTH = 3000;
const MAX_RESULTS = 3;

function tokens(value: string): string[] {
  const normalized = value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return normalized.match(/[a-z0-9]+/g) ?? [];
}

/**
 * Recuperación lexical acotada y determinista del corpus exclusivamente sintético.
 * Sólo coinciden términos completos o frases contiguas del vocabulario curado; una consulta sin
 * evidencia devuelve []. No hay acceso a datos del negocio ni al proveedor de IA.
 */
export function retrieveSyntheticKnowledge(question: string): readonly KnowledgeMatch[] {
  if (typeof question !== 'string' || question.length > MAX_QUERY_LENGTH || !question.trim()) return [];
  const words = tokens(question);
  const terms = new Set(words);
  const normalizedQuery = ' '+words.join(' ')+' ';
  return syntheticCorpus.flatMap(fragment => {
    const keywords = new Set(fragment.keywords.map(keyword => tokens(keyword).join(' ')));
    const titleWords = new Set(tokens(fragment.title));
    let score = 0;
    for (const word of keywords) {
      if (word.includes(' ')) {
        if (normalizedQuery.includes(' '+word+' ')) score += 2;
      } else if (terms.has(word)) score += titleWords.has(word) ? 2 : 1;
    }
    return score > 0 ? [{ fragment, score }] : [];
  }).sort((a, b) => b.score - a.score || a.fragment.id.localeCompare(b.fragment.id, 'en'))
    .slice(0, MAX_RESULTS);
}

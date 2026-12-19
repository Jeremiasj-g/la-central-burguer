/** Contrato compartido entre indexación y recuperación. Cambiar el modelo o las dimensiones exige reindexar. */
export const EMBEDDING_MODEL = 'gemini-embedding-001';
export const EMBEDDING_DIMENSION = 768;
export const KNOWLEDGE_DEV_URL = 'https://vsfcjmyiiviyydvbdlrn.supabase.co';
export const SEMANTIC_MIN_SIMILARITY = 0.60;

export function validEmbedding(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === EMBEDDING_DIMENSION &&
    value.every(n => typeof n === 'number' && Number.isFinite(n)) &&
    value.some(n => n !== 0);
}

/** El proveedor puede omitir el consumo; AI SDK lo representa como NaN. */
export function normalizeEmbeddingTokens(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

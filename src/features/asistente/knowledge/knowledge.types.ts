export type KnowledgeModule = 'catalogo' | 'recetas' | 'promociones' | 'pedidos' | 'cobros' | 'reportes';

/** Esta etapa sólo admite material ficticio redactado para el prototipo. */
export interface SyntheticKnowledgeFragment {
  readonly id: string;
  readonly module: KnowledgeModule;
  readonly title: string;
  readonly version: number;
  readonly classification: 'synthetic';
  readonly source: string;
  readonly keywords: readonly string[];
  readonly content: string;
}

export interface KnowledgeMatch {
  readonly fragment: SyntheticKnowledgeFragment;
  readonly score: number;
}

/** Instantánea de la evidencia de ensayo que acompañó una respuesta. */
export type KnowledgeSource = Pick<SyntheticKnowledgeFragment,'id'|'title'|'version'|'classification'|'source'|'content'>;

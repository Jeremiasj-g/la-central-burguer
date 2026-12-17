import { BookOpen } from 'lucide-react';
import type { KnowledgeSource } from '../knowledge/knowledge.types';

export function AssistantSources({sources}:{sources:readonly KnowledgeSource[]|undefined}) {
  if(!sources)return null;
  if(!sources.length)return <p className="text-xs text-neutral-500">Sin fuentes de conocimiento coincidentes; no se consultaron datos del negocio.</p>;
  return <section aria-label="Fuentes recuperadas" className="space-y-2 text-xs text-neutral-600">
    <p className="flex items-center gap-2 font-medium"><BookOpen size={15} className="shrink-0 text-central-orange"/> Fuentes recuperadas · Datos ficticios</p>
    <ul className="space-y-1.5">
      {sources.map(source=><li key={source.id}>
        <details className="rounded-lg border border-neutral-200 bg-neutral-50 p-2.5">
          <summary className="cursor-pointer break-words rounded-sm font-medium text-neutral-700 focus-visible:outline-2 focus-visible:outline-central-orange">{source.title} <span className="font-normal text-neutral-500">· v{source.version}</span></summary>
          <p className="mt-2 break-words leading-relaxed">{source.content}</p>
          <p className="mt-2 break-words text-neutral-500">{source.source} · {source.id}</p>
        </details>
      </li>)}
    </ul>
  </section>;
}

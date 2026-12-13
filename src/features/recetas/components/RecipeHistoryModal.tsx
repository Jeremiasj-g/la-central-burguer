'use client';

import { useRef, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { useRecipeHistory } from '../hooks/useRecipeHistory';
import { restoreRecipeVersion, type RecipeVersion } from '../services/recipe-history.service';

type Product = { id: string; name: string };
type Props = { product: Product | null; onClose: () => void; onRestored: () => Promise<void> };
const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Argentina/Cordoba' });
const quantityFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 4 });
const labels: Record<RecipeVersion['kind'], string> = { baseline: 'Versión inicial', edit: 'Receta modificada', restore: 'Versión restaurada' };

export function RecipeHistoryModal({ product, onClose, onRestored }: Props) {
  return product ? <HistoryContent key={product.id} product={product} onClose={onClose} onRestored={onRestored} /> : null;
}

function HistoryContent({ product, onClose, onRestored }: Omit<Props, 'product'> & { product: Product }) {
  const history = useRecipeHistory(product.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const busy = useRef(false);
  const versions = history.data?.versions.slice(0, 10) ?? [];
  const selected = versions.find(version => version.id === selectedId) ?? versions[0];
  const current = history.data?.currentVersionId;
  const canRestore = !!selected && !!current && selected.id !== current;
  async function restore() {
    if (!selected || !current || !canRestore || busy.current) return;
    busy.current = true; setRestoring(true); setRestoreError(null);
    try { await restoreRecipeVersion(product.id, selected.id, current); }
    catch (issue) {
      setRestoreError(issue instanceof Error ? issue.message : 'No se pudo restaurar la receta.');
      busy.current = false; setRestoring(false); return;
    }
    busy.current = false;
    await onRestored();
  }
  function resetSelection() { setSelectedId(null); setConfirm(false); setRestoreError(null); }
  return (
    <Modal open onClose={() => { if (!busy.current) { if (confirm) setConfirm(false); else onClose(); } }} size="lg" theme="light"
      title={'Historial de recetas · ' + product.name} panelClassName="!rounded-[20px] !border-neutral-200/80 !bg-white">
      {history.loading ? <div aria-label="Cargando historial" aria-busy="true" className="space-y-3">{Array.from({length:4},(_,index)=><div key={index} className="h-16 rounded-[11px] bg-neutral-100 animate-pulse motion-reduce:animate-none"/>)}</div>
      : history.error ? <div role="alert" className="space-y-3 py-5 text-sm text-red-700"><p>{history.error}</p><Button variant="secondary" onClick={history.retry}>Reintentar</Button></div>
      : !versions.length ? <div className="py-10 text-center text-neutral-500"><History className="mx-auto mb-3" size={24}/><p className="text-sm">Todavía no hay versiones registradas.</p></div>
      : <div className="space-y-5">
        <div className="grid min-w-0 gap-5 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section aria-label="Versiones disponibles" className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold text-neutral-900">Versiones</h3>
            <div className="divide-y divide-neutral-100 border-y border-neutral-200">
              {versions.map(version => <button key={version.id} type="button" disabled={restoring || confirm}
                aria-pressed={selected?.id === version.id} onClick={() => { setSelectedId(version.id); setRestoreError(null); }}
                className={'w-full rounded-sm px-3 py-3 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-[#d99536] disabled:opacity-60 '+(selected?.id===version.id?'bg-[#fbf5ea]':'hover:bg-neutral-50')}>
                <span className="flex flex-wrap items-center justify-between gap-1 text-[12px] font-medium text-neutral-900">
                  <span>{labels[version.kind]}</span>{version.id===current&&<span className="text-[10px] text-emerald-700">Actual</span>}
                </span>
                <span className="mt-1 block text-[11px] text-neutral-500">{dateFormat.format(new Date(version.recordedAt))}</span>
                <span className="mt-0.5 block break-words text-[11px] text-neutral-500">{version.actorName ?? (version.kind==='baseline'?'Registro inicial':'Sistema / sin usuario registrado')}</span>
              </button>)}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-neutral-500">
              <Button variant="secondary" disabled={history.page===1 || restoring || confirm} onClick={()=>{resetSelection();history.previous();}}>Anterior</Button>
              <span>Pág. {history.page}</span>
              <Button variant="secondary" disabled={(history.data?.versions.length??0)<=10 || restoring || confirm} onClick={()=>{resetSelection();history.next(versions[versions.length-1].id);}}>Siguiente</Button>
            </div>
          </section>
          {selected && <section aria-label="Composición de la versión" className="min-w-0">
            <h3 className="text-sm font-semibold text-neutral-900">Composición guardada</h3>
            <p className="mb-3 mt-1 text-[11px] text-neutral-500">Versión #{selected.id} · {selected.ingredients.length} ingredientes · {selected.components.length} productos</p>
            {selected.sourceVersionId&&<p className="mb-2 text-[11px] text-neutral-500">Restaurada desde la versión #{selected.sourceVersionId}</p>}
            {selected.ingredients.length+selected.components.length===0?<p className="py-4 text-sm text-neutral-500">Esta versión no contiene ingredientes ni productos.</p>:
              <table className="w-full table-fixed text-left text-[12px]"><thead className="border-y border-neutral-200 text-[11px] text-neutral-500"><tr><th scope="col" className="py-2 font-medium">Ingrediente / producto</th><th scope="col" className="w-[38%] py-2 text-right font-medium">Cantidad</th></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {selected.ingredients.map(item=><tr key={item.ingredientId}><td className="break-words py-2 pr-2 text-neutral-800">{item.name}</td><td className="py-2 text-right tabular-nums text-neutral-700">{item.quantity===null?'Sin cantidad':quantityFormat.format(item.quantity)+' '+(item.unit??'')}</td></tr>)}
                  {selected.components.map(item=><tr key={item.productId}><td className="break-words py-2 pr-2 text-neutral-800">{item.name} <span className="text-[10px] text-neutral-400">Producto</span></td><td className="py-2 text-right tabular-nums text-neutral-700">{quantityFormat.format(item.quantity)} unidad(es)</td></tr>)}
                </tbody></table>}
            <p className="mt-3 text-[11px] leading-5 text-neutral-500">Las cantidades y unidades corresponden a esta versión; los nombres son los del catálogo actual.</p>
          </section>}
        </div>
        {restoreError&&<div role="alert" className="text-[12px] text-red-700">{restoreError} <button type="button" disabled={restoring} className="underline" onClick={()=>{resetSelection();history.retry();}}>Actualizar historial</button></div>}
        <div className="border-t border-neutral-200 pt-4">
          {confirm ? <div className="space-y-3">
            <p className="text-sm font-medium text-neutral-900">¿Restaurar la versión #{selected?.id}?</p>
            <p className="text-[12px] leading-5 text-neutral-600">Se reemplazará la receta actual y se conservará en el historial. No se modificarán precios ni ventas anteriores.</p>
            <div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" disabled={restoring} onClick={()=>setConfirm(false)}>Cancelar</Button><Button disabled={restoring} onClick={()=>void restore()}>{restoring?'Restaurando...':'Confirmar restauración'}</Button></div>
          </div> : <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-[11px] leading-5 text-neutral-500">El historial completo comienza con la activación de esta función.</p>
            <Button disabled={!canRestore || restoring} onClick={()=>setConfirm(true)}><RotateCcw size={15}/> Restaurar versión</Button>
          </div>}
        </div>
      </div>}
    </Modal>
  );
}

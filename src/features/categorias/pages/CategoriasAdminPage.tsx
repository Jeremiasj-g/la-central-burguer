'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Layers, Plus, RefreshCw, XCircle } from 'lucide-react';
import type { Category } from '../types/categoria.types';
import { CategoriaForm } from '../components/CategoriaForm';
import { CategoriaTable } from '../components/CategoriaTable';
import { CategoriaTableSkeleton } from '../components/CategoriaTableSkeleton';
import { useCategoriaMutations } from '../hooks/useCategoriaMutations';
import { useCategorias } from '../hooks/useCategorias';
import { useProductos } from '@/features/productos/hooks/useProductos';
import { Button } from '@/shared/components/ui/Button';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { Modal } from '@/shared/components/ui/Modal';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { categoryDraft, matchesCategory, sortCategories, CATEGORY_PAGE_SIZE, type CategoryDraft, type CategoryFormValues, type CategorySort, type CategorySortKey } from '../utils/category-admin.utils';
import { DataLoadError } from '@/shared/components/feedback/DataLoadError';

type PendingAction = { title: string; description: string; confirmLabel: string; tone?: 'default' | 'danger'; run: () => Promise<unknown> | unknown };

export function CategoriasAdminPage() {
  const [editing, setEditing] = useState<Category | null>(null);
  const [open, setOpen] = useState(false);
  const [draft,setDraft]=useState<CategoryDraft>(()=>categoryDraft());
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('all');
  const [contents,setContents]=useState('all');
  const [sort,setSort]=useState<CategorySort>({key:'order',descending:false});
  const [page,setPage]=useState(1);
  const [formError,setFormError]=useState<string|null>(null);
  const savingRef=useRef(false);
  const dirty=open&&JSON.stringify(draft)!==JSON.stringify(categoryDraft(editing));
  const requestNavigation=useAdminUnsavedChanges(dirty);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [pendingFormValues, setPendingFormValues] = useState<CategoryFormValues | null>(null);
  const { categorias, isLoading, error, refresh } = useCategorias({ active: 'all' });
  const mutations = useCategoriaMutations(refresh);
  const { productos, isLoading: productsLoading, error: productsError, refresh: refreshProducts } = useProductos({ active: 'all', available: 'all' });

  useEffect(() => {
    document.body.classList.add('catalog-wallet-active');
    return () => document.body.classList.remove('catalog-wallet-active');
  }, []);

  function openForm(category:Category|null){
    setEditing(category);setDraft(categoryDraft(category));setFormError(null);setOpen(true);
  }
  function closeForm(){
    if(savingRef.current||mutations.isSaving||pendingFormValues)return;
    requestNavigation(()=>{setOpen(false);setEditing(null);setDraft(categoryDraft());setFormError(null);});
  }
  async function confirmAction() {
    if (!pendingAction||savingRef.current) return;
    savingRef.current=true;
    try { await pendingAction.run(); setPendingAction(null); }
    catch { /* mutation reports failure; leave dialog available for retry */ }
    finally { savingRef.current=false; }
  }

  async function confirmFormSave() {
    if (!pendingFormValues||savingRef.current) return;
    savingRef.current=true;
    try {
      if (editing) await mutations.update({ id: editing.id, ...pendingFormValues });
      else await mutations.create(pendingFormValues);
      setPendingFormValues(null);setOpen(false);setEditing(null);setDraft(categoryDraft());setFormError(null);
    } catch(e) {
      setPendingFormValues(null);
      setFormError(e instanceof Error?e.message:'No se pudo guardar la categoría.');
    } finally {savingRef.current=false;}
  }

  const activeCount = categorias.filter((category) => category.active).length;
  const inactiveCount = categorias.length - activeCount;
  const counts=useMemo(()=>{
    if(productsLoading||productsError)return null;
    const map=new Map<string,number>();for(const product of productos)map.set(product.categoryId,(map.get(product.categoryId)??0)+1);
    return map;
  },[productos,productsLoading,productsError]);
  const emptyCount=counts===null?null:categorias.filter(c=>!counts.get(c.id)).length;
  const filtered=categorias.filter(c=>matchesCategory(c,search)&&(status==='all'||c.active===(status==='active'))&&(contents==='all'||(counts!==null&&(contents==='empty'?!counts.get(c.id):Boolean(counts.get(c.id))))));
  const listError=error??(contents!=='all'?productsError:null);
  const listLoading=isLoading||(contents!=='all'&&productsLoading);
  const ordered=sortCategories(filtered,sort,counts);
  const safePage=Math.min(page,Math.max(1,Math.ceil(ordered.length/CATEGORY_PAGE_SIZE)));
  const visible=ordered.slice((safePage-1)*CATEGORY_PAGE_SIZE,safePage*CATEGORY_PAGE_SIZE);
  const hasFilters=Boolean(search.trim())||status!=='all'||contents!=='all';
  function changeSort(key:CategorySortKey){setSort(s=>({key,descending:s.key===key?!s.descending:key==='products'||key==='active'}));setPage(1);}
  function clearFilters(){setSearch('');setStatus('all');setContents('all');setPage(1);}

  return (
    <div className="catalog-wallet min-w-0 pb-8">
      <div className="mb-6 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-.045em] text-neutral-950 sm:text-[34px]">Gestión de categorías</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {void Promise.all([refresh(),refreshProducts()]);}}
            disabled={isLoading||productsLoading||mutations.isSaving}
            title="Actualizar categorías"
            aria-label="Actualizar categorías"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-[11px] border border-neutral-200 bg-white text-neutral-600 transition duration-200 hover:bg-neutral-50 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-central-orange/25 active:scale-[.97] motion-reduce:transition-none disabled:opacity-50"
          >
            <RefreshCw size={15} className={isLoading||productsLoading ? 'animate-spin motion-reduce:animate-none' : ''} />
          </button>
          <Button
            size="sm"
            className="!h-9 !rounded-[11px] !px-3 !text-[12px] !font-medium !shadow-none transition duration-200 active:scale-[.98]"
            onClick={() => openForm(null)} disabled={mutations.isSaving}
          >
            <Plus size={16} strokeWidth={1.9} /> Nueva categoría
          </Button>
        </div>
      </div>

      <section aria-label="Resumen de categorías" className="relative mb-5 flex min-w-0 flex-col overflow-hidden rounded-[23px] bg-[#191b20] p-5 text-white shadow-[0_2px_8px_rgba(17,16,15,.07)] sm:p-6 lg:flex-row lg:items-end lg:justify-between">
        <span className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-central-orange/10 blur-[60px]" aria-hidden="true" />
        <div className="relative min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-[12px] border border-white/10 bg-white/[.08]"><Layers size={18} strokeWidth={1.7} className="text-white/80" /></span>
            <span className="text-[11px] font-medium uppercase tracking-[.12em] text-white/45">Tu catálogo</span>
          </div>
          <p className="mt-5 text-[12px] text-white/60">Categorías registradas</p>
          <p className="mt-1 text-[clamp(2.5rem,5vw,3.5rem)] font-semibold leading-none tracking-[-.055em] tabular-nums">{isLoading||error ? '—' : categorias.length.toLocaleString('es-AR')}</p>
        </div>
        <div className="relative mt-6 grid min-w-0 grid-cols-3 gap-3 border-t border-white/10 pt-5 sm:max-w-[570px] lg:mt-0 lg:w-[52%] lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <div>
            <div className="flex items-center gap-1.5 text-white/55"><CheckCircle2 size={14} strokeWidth={1.8} className="text-emerald-300" /><span className="text-[11px]">Activas</span></div>
            <p className="mt-2 text-[25px] font-semibold leading-none tracking-[-.045em] tabular-nums text-[#c7f0d7]">{isLoading||error ? '—' : activeCount}</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <div className="flex items-center gap-1.5 text-white/55"><XCircle size={14} strokeWidth={1.8} className="text-white/60" /><span className="text-[11px]">Inactivas</span></div>
            <p className="mt-2 text-[25px] font-semibold leading-none tracking-[-.045em] tabular-nums text-white/80">{isLoading||error ? '—' : inactiveCount}</p>
          </div>
          <div className="min-w-0 border-l border-white/10 pl-3 sm:pl-4">
            <div className="flex items-center gap-1.5 text-white/55"><span className="text-[13px] text-amber-300">!</span><span className="text-[11px]">Vacías</span></div>
            <p className="mt-2 text-[25px] font-semibold leading-none tabular-nums text-amber-200">{isLoading||error||emptyCount===null ? '—' : emptyCount}</p>
          </div>
        </div>
      </section>

      <section aria-label="Filtros de categorías" className="mb-5 rounded-[20px] border border-neutral-200/70 bg-white p-4 sm:p-5">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_200px_200px]">
          <label className="grid gap-1.5 text-[11px] font-medium text-neutral-500 sm:col-span-2 xl:col-span-1">Buscar<Input type="search" placeholder="Buscar categoría o descripción" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} className="!h-10 !rounded-[11px] !bg-[#f7f7f9] !text-[12px] !shadow-none"/></label>
          <div><span className="mb-1.5 block text-[11px] font-medium text-neutral-500">Estado</span><Select aria-label="Estado de categoría" variant="light" value={status} onValueChange={v=>{setStatus(v);setPage(1);}} options={[{value:'all',label:'Todos los estados'},{value:'active',label:'Activas'},{value:'inactive',label:'Inactivas'}]} className="!rounded-[11px] !bg-[#f7f7f9] !text-[12px] !shadow-none" contentClassName="!shadow-[0_4px_14px_rgba(17,16,15,.08)]"/></div>
          <div><span className="mb-1.5 block text-[11px] font-medium text-neutral-500">Productos asociados</span><Select aria-label="Productos asociados" variant="light" disabled={counts===null} value={contents} onValueChange={v=>{setContents(v);setPage(1);}} options={[{value:'all',label:'Todas'},{value:'with',label:'Con productos'},{value:'empty',label:'Vacías'}]} className="!rounded-[11px] !bg-[#f7f7f9] !text-[12px] !shadow-none" contentClassName="!shadow-[0_4px_14px_rgba(17,16,15,.08)]"/></div>
        </div>
        {productsError&&<p role="alert" className="mt-3 text-xs text-red-700">No se pudieron consultar los productos asociados. <button type="button" className="underline focus-visible:outline-central-orange" onClick={()=>void refreshProducts()}>Reintentar</button></p>}
      </section>
      <div className="mb-3 flex min-w-0 items-center justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-[20px] font-semibold tracking-[-.035em] text-neutral-950">Listado de categorías</h2>
          <p className="mt-0.5 text-[11px] text-neutral-500">{listError?'No se pudo cargar el listado':listLoading?'Actualizando datos…':`${filtered.length} ${filtered.length===1?'resultado':'resultados'}`}</p>
        </div>
        {hasFilters&&<button type="button" onClick={clearFilters} className="inline-flex items-center gap-1.5 rounded-full bg-central-orange/10 px-3 py-1.5 text-[11px] font-medium text-central-ember focus-visible:outline-central-orange"><XCircle size={12}/> Limpiar filtros</button>}
      </div>

      {listError
        ? <DataLoadError message={listError} onRetry={async()=>{await Promise.all([refresh(),refreshProducts()]);}} />
        : listLoading
          ? <CategoriaTableSkeleton rows={Math.min(categorias.length||CATEGORY_PAGE_SIZE,CATEGORY_PAGE_SIZE)} />
          : <div className="min-w-0 xl:overflow-hidden xl:rounded-[20px] xl:border xl:border-neutral-200/75 xl:bg-white"><CategoriaTable
              categories={visible} counts={counts} sort={sort} onSort={changeSort} hasFilters={hasFilters} busy={mutations.isSaving}
              onEdit={openForm}
              onDelete={(id) => setPendingAction({ title: 'Eliminar categoría', description: '¿Seguro que querés eliminar esta categoría? Esto quita la categoría del menú.', confirmLabel: 'Eliminar', tone: 'danger', run: () => mutations.remove(id) })}
              onToggleActive={(id) => setPendingAction({ title: 'Cambiar estado de categoría', description: '¿Seguro que querés activar o desactivar esta categoría?', confirmLabel: 'Confirmar cambio', run: () => mutations.toggleActive(id) })}
            /><TablePagination page={safePage} pageSize={CATEGORY_PAGE_SIZE} totalItems={ordered.length} onPageChange={setPage}/></div>}

      <Modal open={open} onClose={closeForm} title={editing ? 'Editar categoría' : 'Nueva categoría'} theme="light" panelClassName="!rounded-[20px] !border-neutral-200/80 !bg-white !shadow-[0_8px_24px_rgba(17,16,15,.12)]">
        <CategoriaForm key={editing?.id??'new'} values={draft} onChange={v=>{setDraft(v);setFormError(null);}} editing={Boolean(editing)} isSaving={mutations.isSaving||Boolean(pendingFormValues)} error={formError} onCancel={closeForm} onSubmit={(values)=>{setFormError(null);setPendingFormValues(values);}}/>
      </Modal>
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ''}
        description={pendingAction?.description ?? ''}
        confirmLabel={pendingAction?.confirmLabel}
        tone={pendingAction?.tone}
        theme="light"
        isLoading={mutations.isSaving}
        onCancel={() => {if(!savingRef.current)setPendingAction(null);}}
        onConfirm={confirmAction}
      />
      <ConfirmDialog
        open={Boolean(pendingFormValues)}
        title={editing ? 'Guardar cambios de categoría' : 'Crear categoría'}
        description={editing ? '¿Seguro que querés guardar los cambios de esta categoría?' : '¿Seguro que querés crear esta categoría?'}
        confirmLabel={editing ? 'Guardar cambios' : 'Crear categoría'}
        theme="light"
        isLoading={mutations.isSaving}
        onCancel={() => {if(!savingRef.current)setPendingFormValues(null);}}
        onConfirm={confirmFormSave}
      />
    </div>
  );
}

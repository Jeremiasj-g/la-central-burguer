'use client';

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { CalendarDays, Check, Plus } from 'lucide-react';
import { toast } from 'react-toastify';
import { useIngredientes } from '@/features/ingredientes/hooks/useIngredientes';
import { useRecetas } from '@/features/recetas/hooks/useRecetas';
import { buildProductRecipeCosts } from '@/features/recetas/utils/recipe-cost.utils';
import styles from '../components/campaign-editor.module.css';
import { CampaignProfitability } from '../components/CampaignProfitability';
import { useCategorias } from '@/features/categorias/hooks/useCategorias';
import { useProductos } from '@/features/productos/hooks/useProductos';
import { formatCurrency } from '@/shared/utils/format.utils';
import { useBusinessConfig } from '@/features/configuracion/hooks/useBusinessConfig';
import { Button } from '@/shared/components/ui/Button';
import { DatePickerField } from '@/shared/components/ui/DatePickerField';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { Input } from '@/shared/components/ui/Input';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { Modal } from '@/shared/components/ui/Modal';
import { DataLoadError } from '@/shared/components/feedback/DataLoadError';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { adminTabClass,adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { CampaignTable } from '../components/CampaignTable';
import { useCategoryDiscounts } from '../hooks/useCategoryDiscounts';
import type { CategoryDiscountCampaign } from '../types/descuento.types';
import { businessDate,campaignStatus,campaignPrice,campaignOverlapPrice,campaignRisk,validateCampaign,campaignFingerprint,campaignTarget,sortCampaigns,filterCampaignPickerProducts,normalizeCampaignText,statusLabels,CAMPAIGN_PAGE_SIZE,type CampaignDraft,type CampaignSort,type CampaignSortKey,type CampaignStatus } from '../utils/descuentos.utils';
import { removeCategoryDiscount, saveCategoryDiscount, setCategoryDiscountEnabled } from '../services/descuentos.service';

const control = '!h-10 !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !text-[13px] !font-normal !text-neutral-900 placeholder:!text-neutral-400 !shadow-none transition-colors duration-200 motion-reduce:transition-none focus:!border-central-orange/45 focus:!bg-white';
// Keep native checkbox activation and keyboard navigation, but avoid browser
// auto-scrolling a nested list when focus comes from a pointer click.
function focusPickerControl(event:MouseEvent<HTMLLabelElement|HTMLButtonElement>){
  if(event.button!==0||event.defaultPrevented)return;
  const control=event.currentTarget instanceof HTMLButtonElement
    ?event.currentTarget:event.currentTarget.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if(!control||control.disabled||control.matches(':disabled'))return;
  event.preventDefault();
  control.focus({preventScroll:true});
}
function emptyForm(today: string): CampaignDraft {
  return { title: '', category_ids: [], product_id: null, product_ids: [], discount_percent: 25, mode:'percentage',fixed_price:null, starts_on: today, ends_on: today, enabled: true };
}
export function DescuentosAdminPage() {
  const { categorias, isLoading:categoriesLoading,error: categoriesError, refresh: refreshCategories } = useCategorias({ active: 'all' });
  const { productos, isLoading:productsLoading,error: productsError, refresh: refreshProducts } = useProductos({ active: 'all', available: 'all' });
  const { ingredientes,isLoading:ingredientsLoading,error:ingredientsError }=useIngredientes({active:'all'});
  const { recetas,isLoading:recipesLoading,error:recipesError }=useRecetas();
  const costs=useMemo(()=>buildProductRecipeCosts(productos,new Map(recetas.map(r=>[r.productId,r])),new Map(ingredientes.map(i=>[i.id,i]))),[productos,recetas,ingredientes]);
  const { config } = useBusinessConfig();
  const { campaigns, loading, error, refresh } = useCategoryDiscounts();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const today = businessDate(now, config?.timezone);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [targetKind, setTargetKind] = useState<'category' | 'product'>('category');
  const [productSearch, setProductSearch] = useState('');
  const [originalProductIds,setOriginalProductIds]=useState<string[]>([]);
  const [form, setForm] = useState<CampaignDraft>(() => emptyForm(businessDate(new Date())));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<CategoryDiscountCampaign | null>(null);
  const [toggling,setToggling]=useState<CategoryDiscountCampaign|null>(null);
  const [confirmSave,setConfirmSave]=useState(false);
  const [formError,setFormError]=useState<string|null>(null);
  const [baseline,setBaseline]=useState('');
  const [editingVersion,setEditingVersion]=useState<string|undefined>();
  const [search,setSearch]=useState('');
  const [statusFilter,setStatusFilter]=useState<CampaignStatus|'all'>('all');
  const [sort,setSort]=useState<CampaignSort>({key:'start',descending:true});
  const [page,setPage]=useState(1);
  const busyRef=useRef(false);
  const dirty=open&&baseline!==campaignFingerprint(form);
  const requestNavigation=useAdminUnsavedChanges(dirty||saving);
  function closeForm(){if(busyRef.current||confirmSave)return;requestNavigation(()=>{setOpen(false);setFormError(null);});}

  const categoriesById = useMemo(()=>new Map(categorias.map(c => [c.id, c.name])),[categorias]);
  const productsById = new Map(productos.map(p => [p.id, p]));
  const selectedProductIds = new Set(form.product_ids);
  const [marginReference,setMarginReference]=useState<number|undefined>(20);
  const costReady=!ingredientsLoading&&!recipesLoading&&!ingredientsError&&!recipesError&&!productsLoading&&!productsError;
  const affected=productos.filter(p=>targetKind==='product'?selectedProductIds.has(p.id):p.active&&form.category_ids.includes(p.categoryId));
  const analysis=affected.map(p=>{const cost=costReady&&costs.get(p.id)?.complete?costs.get(p.id)!.cost:null;const own=campaignPrice(p.currentPrice,form);const price=campaignOverlapPrice(campaigns,form,p.id,p.categoryId,p.currentPrice,editingId);return {id:p.id,name:p.name,base:p.currentPrice,own,price,cost,...campaignRisk(price,cost,marginReference??20)};});
  const risks=analysis.filter(p=>p.kind==='loss'||p.kind==='break_even');
  const low=analysis.filter(p=>p.kind==='low');
  const unknown=analysis.filter(p=>p.kind==='unknown');
  const noBenefit=analysis.filter(p=>p.own!==null&&p.own>=p.base);
  const overlap=analysis.filter(p=>p.own!==null&&p.price!==null&&p.price<p.own);
  const filteredProducts=useMemo(()=>filterCampaignPickerProducts(productos,categoriesById,productSearch,originalProductIds),[productos,categoriesById,productSearch,originalProductIds]);
  const productNames=new Map(productos.map(p=>[p.id,p.name]));
  const target=(c:CategoryDiscountCampaign)=>campaignTarget(c,categoriesById,productNames);
  const missingCategories=form.category_ids.filter(id=>!categoriesById.has(id));
  const missingProducts=form.product_ids.filter(id=>!productsById.has(id));
  const term=normalizeCampaignText(search);
  const filtered=sortCampaigns(campaigns.filter(c=>(statusFilter==='all'||campaignStatus(c,today)===statusFilter)&&normalizeCampaignText(c.title+' '+target(c)).includes(term)),sort,today,target);
  const safePage=Math.min(page,Math.max(1,Math.ceil(filtered.length/CAMPAIGN_PAGE_SIZE)));
  const hasFilters=!!term||statusFilter!=='all';
  const busy=saving||confirmSave||!!deleting||!!toggling||open;
  const dataLoading=loading||categoriesLoading||productsLoading;
  const dataError=error||categoriesError||productsError;
  function changeSort(key:CampaignSortKey){setSort(s=>({key,descending:s.key===key?!s.descending:['discount','start','end'].includes(key)}));setPage(1);}
  const activeCount = campaigns.filter(c => campaignStatus(c, today) === 'active').length;
  const futureCount = campaigns.filter(c => campaignStatus(c, today) === 'scheduled').length;

  function startNew() {
    setEditingId(undefined);
    setOriginalProductIds([]);
    setProductSearch('');
    setTargetKind('category');
    const draft=emptyForm(today);setForm(draft);setBaseline(campaignFingerprint(draft));setEditingVersion(undefined);setFormError(null);
    setOpen(true);
  }
  function startEdit(c: CategoryDiscountCampaign) {
    setEditingId(c.id);
    setProductSearch('');
    const productIds = c.product_ids?.length ? c.product_ids : (c.product_id ? [c.product_id] : []);
    setOriginalProductIds([...productIds]);
    setTargetKind(productIds.length ? 'product' : 'category');
    const draft:CampaignDraft={ mode:c.mode??'percentage',fixed_price:c.fixed_price??null,title:c.title,category_ids:c.category_ids,product_id:null,product_ids:productIds,discount_percent:c.discount_percent===null?undefined:Number(c.discount_percent),starts_on:c.starts_on,ends_on:c.ends_on,enabled:c.enabled };setForm(draft);setBaseline(campaignFingerprint(draft));setEditingVersion(c.updated_at);setFormError(null);
    setOpen(true);
  }
  function validateForm(){
    const issue=validateCampaign(form);
    if(issue)return issue;
    if(dataLoading||dataError)return 'Actualizá el catálogo antes de guardar.';
    if(form.category_ids.some(id=>!categoriesById.has(id))||form.product_ids.some(id=>!productsById.has(id)))return 'Quitá los productos o categorías que ya no están disponibles.';
    return null;
  }
  async function save(){
    if(busyRef.current)return;
    const issue=validateForm();if(issue){setConfirmSave(false);setFormError(issue);return;}
    busyRef.current=true;setSaving(true);
    try{await saveCategoryDiscount({...form,discount_percent:form.mode==='fixed_price'?null:form.discount_percent!,fixed_price:form.mode==='fixed_price'?form.fixed_price!:null},editingId,editingVersion);setConfirmSave(false);setOpen(false);await refresh();toast.success(editingId?'Campaña actualizada.':'Campaña creada.');}
    catch(e){setConfirmSave(false);setFormError(e instanceof Error?e.message:'No se pudo guardar la campaña.');}
    finally{busyRef.current=false;setSaving(false);}
  }
  async function toggle(){
    if(!toggling||busyRef.current)return;
    const c=toggling;busyRef.current=true;setSaving(true);
    try{await setCategoryDiscountEnabled(c.id,!c.enabled,c.updated_at);setToggling(null);await refresh();toast.success(c.enabled?'Campaña pausada.':'Campaña habilitada.');}
    catch(e){toast.error(e instanceof Error?e.message:'No se pudo cambiar el estado.');setToggling(null);await refresh();}
    finally{busyRef.current=false;setSaving(false);}
  }
  async function remove(){
    if(!deleting||busyRef.current)return;
    busyRef.current=true;setSaving(true);
    try{await removeCategoryDiscount(deleting.id,deleting.updated_at);setDeleting(null);await refresh();toast.success('Campaña eliminada.');}
    catch(e){toast.error(e instanceof Error?e.message:'No se pudo eliminar.');setDeleting(null);await refresh();}
    finally{busyRef.current=false;setSaving(false);}
  }

  return (
    <div className="min-w-0 pb-8">
      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-semibold tracking-[-.045em] text-neutral-950">Ofertas y descuentos</h1>
        </div>
        <Button className="!h-10 !rounded-[11px] !px-4 !text-[12px] !font-medium !shadow-none" disabled={busy||dataLoading||!!dataError} onClick={startNew}>
          <Plus size={16} /> Nueva campaña
        </Button>
      </header>

      <div className="mb-6 flex flex-wrap items-center gap-x-7 gap-y-2 border-b border-neutral-200 pb-5">
        <div><p className="text-[11px] text-neutral-500">Campañas</p><p className="text-[27px] font-semibold tabular-nums text-neutral-950">{dataLoading||dataError?'—':campaigns.length}</p></div>
        <div><p className="text-[11px] text-neutral-500">Activas hoy</p><p className="text-[27px] font-semibold tabular-nums text-emerald-700">{dataLoading||dataError?'—':activeCount}</p></div>
        <div><p className="text-[11px] text-neutral-500">Próximas</p><p className="text-[27px] font-semibold tabular-nums text-amber-700">{dataLoading||dataError?'—':futureCount}</p></div>
        <span className="ml-auto flex items-center gap-1.5 text-[11px] text-neutral-500"><CalendarDays size={14} /> Fechas según el horario del local</span>
      </div>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <label className="block min-w-0 flex-1 text-[11px] font-medium text-neutral-500 sm:max-w-[340px]">Buscar campaña<Input type="search" placeholder="Buscar campaña, producto o categoría" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} className={'mt-1.5 '+control+' !shadow-none'}/></label>
        <div role="group" aria-label="Estado de campaña" className={adminTabListClass+' min-w-0'}>{(['all','active','scheduled','paused','finished'] as const).map(id=><button key={id} type="button" aria-pressed={statusFilter===id} onClick={()=>{setStatusFilter(id);setPage(1);}} className={adminTabClass(statusFilter===id)+' whitespace-nowrap focus-visible:outline-offset-[-3px]'}>{id==='all'?'Todas':statusLabels[id]}</button>)}</div>
        {hasFilters&&<button type="button" className="text-xs font-medium text-central-ember hover:underline focus-visible:outline-central-orange" onClick={()=>{setSearch('');setStatusFilter('all');setPage(1);}}>Limpiar filtros</button>}
      </div>
      {dataError?<DataLoadError message={dataError} onRetry={async()=>{await Promise.all([refresh(),refreshCategories(),refreshProducts()]);}}/>:<CampaignTable rows={filtered.slice((safePage-1)*CAMPAIGN_PAGE_SIZE,safePage*CAMPAIGN_PAGE_SIZE)} total={filtered.length} page={safePage} onPageChange={setPage} sort={sort} onSort={changeSort} today={today} target={target} busy={busy} loading={dataLoading} filtered={hasFilters} onEdit={startEdit} onToggle={setToggling} onDelete={setDeleting}/>}
      <p className="mt-4 text-[11px] leading-5 text-neutral-500">Las ofertas respetan el horario local: inicio y fin incluidos. Si coinciden una oferta por producto y otra por categoría, se aplica el menor precio final disponible, sin acumular ofertas.</p>

      <Modal
        open={open}
        onClose={closeForm}
        title={editingId ? 'Editar campaña' : 'Nueva campaña'}
        size="xl"
        theme="light"
        focusScrollMode="text-entry"
        panelClassName="!max-w-[1180px] h-[min(88dvh,900px)] !rounded-[20px] !border-neutral-200/80 !shadow-[0_8px_24px_rgba(17,16,15,.12)]"
        bodyClassName={styles.modalBody+" sm:!px-6"}
        footerClassName="border-t border-neutral-100 bg-white px-4 py-3 sm:px-6"
        footer={<div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={closeForm} disabled={saving||confirmSave} className="!h-9 !rounded-[10px] !border-neutral-200 !px-4 !text-[12px] !font-medium !shadow-none">Cancelar</Button><Button type="submit" form="campaign-editor-form" disabled={saving||confirmSave} className="!h-9 !rounded-[10px] !px-4 !text-[12px] !font-medium !shadow-none">{saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Crear campaña'}</Button></div>}
        titleClassName="!text-[20px] !font-semibold !tracking-[-.035em]"
        closeButtonClassName="!rounded-[10px]"
      >
        <form id="campaign-editor-form" onSubmit={event=>{event.preventDefault();if(saving||confirmSave)return;const issue=validateForm();setFormError(issue);if(!issue)setConfirmSave(true);}} className="space-y-4">
          <div className={styles.noticeSlot} data-visible={!!formError}><div><p role="alert" className="pb-2 text-xs text-red-700">{formError}</p></div></div>
          <fieldset disabled={saving||confirmSave} className="min-w-0 space-y-4">
          <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-7">
          <div className="min-w-0 space-y-3">
          <label className="block text-[11px] font-medium text-neutral-500">
            Nombre de la campaña
            <Input className={`mt-1.5 ${control}`} value={form.title} maxLength={100} required
              onChange={e => setForm(s => ({ ...s, title: e.target.value }))} placeholder="Ej.: Fin de semana burger" />
          </label>

          <fieldset>
            <legend className="mb-2 text-[12px] font-medium text-neutral-700">Aplicar oferta a</legend>
            <div className={adminTabListClass} role="group" aria-label="Alcance del descuento">
              <button type="button" aria-pressed={targetKind === 'category'}
                onClick={() => { setTargetKind('category'); setForm(current => ({ ...current,mode:'percentage',discount_percent:current.discount_percent??25,fixed_price:null, product_id: null, product_ids: [] })); }}
                className={adminTabClass(targetKind === 'category')+' flex-1'}>
                Categorías
              </button>
              <button type="button" aria-pressed={targetKind === 'product'}
                onClick={() => { setTargetKind('product'); setForm(current => ({ ...current, category_ids: [], product_id: null })); }}
                className={adminTabClass(targetKind === 'product')+' flex-1'}>
                Productos
              </button>
            </div>
          </fieldset>
          <div className={styles.selectionArea}>
          {targetKind === 'category' ? (
            <fieldset key="categories" className={styles.enter}>
              <legend className="mb-2 text-[12px] font-medium text-neutral-700">Categorías incluidas</legend>
            <div className="grid h-[224px] content-start grid-cols-1 gap-x-3 gap-y-1.5 overflow-y-auto sm:grid-cols-2">
              {categorias.map(c => (
                <label key={c.id} onMouseDown={focusPickerControl} className="group flex min-h-8 cursor-pointer items-center gap-2.5 rounded-[8px] px-1.5 py-1 text-[12px] font-normal text-neutral-700 transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-50">
                  <span className="relative grid h-[16px] w-[16px] shrink-0 place-items-center">
                    <input
                      type="checkbox"
                      checked={form.category_ids.includes(c.id)}
                      className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      onChange={e => setForm(s => ({ ...s, category_ids: e.target.checked
                        ? [...s.category_ids, c.id] : s.category_ids.filter(id => id !== c.id) }))}
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[4px] border border-neutral-300 bg-white transition-colors duration-200 motion-reduce:transition-none peer-checked:border-central-orange peer-checked:bg-central-orange peer-focus-visible:ring-2 peer-focus-visible:ring-central-orange/35 peer-focus-visible:ring-offset-2" />
                    <Check aria-hidden="true" size={12} strokeWidth={2.8} className="pointer-events-none relative text-white opacity-0 transition-opacity duration-200 motion-reduce:transition-none peer-checked:opacity-100" />
                  </span>
                  <span className="min-w-0">{c.name}{!c.active?' · Inactiva':''}</span>
                </label>
              ))}
            </div>
          </fieldset>
          ) : (
            <fieldset key="products" className={"min-w-0 "+styles.enter}>
              <legend className="mb-2 text-[12px] font-medium text-neutral-700">Productos incluidos</legend>
              <label className="mb-1 block text-[11px] text-neutral-500" htmlFor="campaign-product-search">Buscar productos</label><Input
                id="campaign-product-search" type="search"
                value={productSearch}
                onChange={(event) => setProductSearch(event.target.value)}
                placeholder="Buscar productos o categorías..."
                aria-label="Buscar productos para la oferta"
                className={control}
              />
              <div className="mt-2 grid min-h-[36px] grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 text-[11px]">
                <span aria-live="polite" className="text-[11px] font-medium text-neutral-500">
                  {form.product_ids.length} {form.product_ids.length === 1 ? 'producto seleccionado' : 'productos seleccionados'}
                </span>
                <button type="button" onMouseDown={focusPickerControl} disabled={!filteredProducts.some(p=>!selectedProductIds.has(p.id))} className="min-h-8 text-[11px] font-medium text-central-ember focus-visible:outline-central-orange disabled:opacity-40" onClick={()=>setForm(s=>({...s,product_ids:[...new Set([...s.product_ids,...filteredProducts.map(p=>p.id)])]}))}>Seleccionar resultados ({filteredProducts.length})</button>
                <button type="button" onMouseDown={focusPickerControl} disabled={form.product_ids.length===0} onClick={() => setForm(current => ({ ...current, product_ids: [] }))}
                    className="min-h-8 text-[11px] font-medium text-neutral-500 transition-colors duration-200 motion-reduce:transition-none hover:text-red-600 disabled:opacity-40">
                    Limpiar
                  </button>
              </div>
              <div className={"custom-scrollbar mt-1 h-[224px] space-y-0.5 overflow-y-auto "+styles.stableScroll} role="group" aria-label="Seleccionar productos de la promoción">
                {filteredProducts.length === 0 ? (
                  <p className="py-5 text-center text-[12px] text-neutral-500">No encontramos productos con esa búsqueda.</p>
                ) : filteredProducts.map(product => {
                  const checked = selectedProductIds.has(product.id);
                  return (
                    <label key={product.id} onMouseDown={focusPickerControl} className={`group flex h-14 cursor-pointer items-center gap-3 rounded-[10px] px-2.5 py-2 transition-colors duration-200 motion-reduce:transition-none ${checked ? 'bg-central-orange/10' : 'hover:bg-neutral-50'}`}>
                      <span className="relative grid h-[18px] w-[18px] shrink-0 place-items-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                          onChange={(event) => setForm(current => ({
                            ...current,
                            product_id: null,
                            product_ids: event.target.checked
                              ? [...current.product_ids, product.id]
                              : current.product_ids.filter(id => id !== product.id),
                          }))}
                        />
                        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[5px] border border-neutral-300 bg-white transition-colors duration-200 motion-reduce:transition-none peer-checked:border-central-orange peer-checked:bg-central-orange peer-focus-visible:ring-2 peer-focus-visible:ring-central-orange/30" />
                        <Check size={13} strokeWidth={2.8} aria-hidden="true" className="pointer-events-none relative text-white opacity-0 peer-checked:opacity-100" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-medium text-neutral-800" title={product.name}>{product.name}</span>
                        <span className="block truncate text-[11px] text-neutral-400">{categoriesById.get(product.categoryId) ?? 'Sin categoría'}{!product.active ? ' · Inactivo' : ''}</span>
                      </span>
                      <span className="w-[100px] shrink-0 text-right text-[11px] tabular-nums text-neutral-500"><span className={"block leading-4 transition-colors duration-200 motion-reduce:transition-none "+(checked?"text-[10px] line-through":"font-medium")}>{formatCurrency(product.currentPrice)}</span><span aria-hidden={!checked} className={"block h-4 font-semibold leading-4 text-emerald-700 transition-opacity duration-200 motion-reduce:transition-none "+(checked?"opacity-100":"opacity-0")}>{checked?(campaignPrice(product.currentPrice,form)===null?"—":formatCurrency(campaignPrice(product.currentPrice,form)!)):"—"}</span></span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] leading-5 text-neutral-500">
                Los productos marcados reciben la misma modalidad de oferta. Nunca se aumenta el precio habitual.
              </p>
            </fieldset>
          )}
          </div>
          {!dataLoading&&!dataError&&(missingCategories.length>0||missingProducts.length>0)&&<div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-3 text-xs text-amber-800"><span>Hay {missingCategories.length+missingProducts.length} referencias que ya no están disponibles.</span><button type="button" className="font-medium underline focus-visible:outline-central-orange" onClick={()=>setForm(s=>({...s,category_ids:s.category_ids.filter(id=>categoriesById.has(id)),product_ids:s.product_ids.filter(id=>productsById.has(id))}))}>Quitar referencias</button></div>}
          </div>
          <div className="min-w-0 space-y-3 lg:border-l lg:border-neutral-100 lg:pl-7">
          <div className="min-h-[70px]">
          {targetKind==='product'?<fieldset className={styles.enter}><legend className="mb-2 text-[11px] font-medium text-neutral-500">Modalidad de oferta</legend><div role="group" aria-label="Modalidad de oferta" className={adminTabListClass}>{(['percentage','fixed_price'] as const).map(mode=><button key={mode} type="button" aria-pressed={(form.mode??'percentage')===mode} onClick={()=>setForm(s=>({...s,mode,discount_percent:mode==='percentage'?s.discount_percent??25:null,fixed_price:mode==='fixed_price'?s.fixed_price??undefined:null}))} className={adminTabClass((form.mode??'percentage')===mode)+' flex-1'}>{mode==='percentage'?'Porcentaje':'Precio fijo'}</button>)}</div></fieldset>:<div className={styles.enter}><p className="mb-2 text-[11px] font-medium text-neutral-500">Modalidad de oferta</p><p className="flex h-10 items-center border-b border-neutral-200 text-[13px] font-medium text-neutral-800">Porcentaje</p></div>}
          </div>
          <div className={styles.switchSlot+" min-h-[64px]"}>
          <label data-active={form.mode==='fixed_price'} aria-hidden={form.mode!=='fixed_price'} className={styles.switchLayer+" block text-[11px] font-medium text-neutral-500"}>Precio promocional por producto<NumericInput key="fixed" disabled={form.mode!=='fixed_price'} className={`mt-1.5 ${control}`} kind="money" liveMoneyFormat min={0.01} max={9999999999.99} required placeholder="Ej.: $10.000,00" value={form.fixed_price??undefined} onValueChange={value=>setForm(s=>({...s,fixed_price:value}))}/></label><label data-active={form.mode!=='fixed_price'} aria-hidden={form.mode==='fixed_price'} className={styles.switchLayer+" block text-[11px] font-medium text-neutral-500"}>Descuento (%)<NumericInput key="percentage" disabled={form.mode==='fixed_price'} className={`mt-1.5 ${control}`} kind="decimal" maxDecimals={2} min={0.01} max={99.99} required placeholder="Ej.: 25,5" value={form.discount_percent??undefined} onValueChange={value=>setForm(s=>({...s,discount_percent:value}))}/></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <span className="block text-[12px] font-medium text-neutral-700">Fecha de inicio</span>
              <DatePickerField
                value={form.starts_on}
                ariaLabel="Fecha de inicio de la campaña"
                allowClear={false} disabled={saving||confirmSave}
                className={`mt-1.5 ${control} !px-3 !shadow-none`}
                onChange={starts_on => setForm(s => ({
                  ...s,
                  starts_on,
                  // La fecha de finalización nunca puede quedar antes del inicio.
                  ends_on: s.ends_on < starts_on ? starts_on : s.ends_on,
                }))}
              />
            </div>
            <div className="min-w-0">
              <span className="block text-[12px] font-medium text-neutral-700">Fecha de fin (incluida)</span>
              <DatePickerField
                value={form.ends_on}
                minDate={form.starts_on}
                ariaLabel="Fecha de fin de la campaña (incluida)"
                allowClear={false} disabled={saving||confirmSave}
                className={`mt-1.5 ${control} !px-3 !shadow-none`}
                onChange={ends_on => setForm(s => ({ ...s, ends_on }))}
              />
            </div>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-1 text-[12px] font-medium text-neutral-700">
            <span>Campaña habilitada</span>
            <span className="relative inline-flex h-6 w-11 shrink-0 items-center">
              <input
                type="checkbox" role="switch"
                className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                checked={form.enabled}
                onChange={e => setForm(s => ({ ...s, enabled: e.target.checked }))}
                aria-label="Campaña habilitada"
              />
              <span aria-hidden="true" className="pointer-events-none h-6 w-11 rounded-full bg-neutral-200 transition-colors duration-200 motion-reduce:transition-none peer-checked:bg-central-orange peer-focus-visible:ring-2 peer-focus-visible:ring-central-orange/35 peer-focus-visible:ring-offset-2" />
              <span aria-hidden="true" className="pointer-events-none absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(17,16,15,.08)] transition-transform duration-200 motion-reduce:transition-none peer-checked:translate-x-5" />
            </span>
          </label>
          </div>
          </div>
          <CampaignProfitability rows={analysis} loading={ingredientsLoading||recipesLoading} unavailable={!!(ingredientsError||recipesError)} threshold={marginReference} onThreshold={setMarginReference} showThreshold={form.mode!=='fixed_price'}/>
          </fieldset>
        </form>
      </Modal>
      <ConfirmDialog open={confirmSave} onCancel={()=>{if(!busyRef.current)setConfirmSave(false);}} onConfirm={save} title={editingId?'Guardar cambios':'Crear campaña'} description={["Se aplicará la oferta durante la vigencia indicada. El precio habitual no se modifica.",risks.length?"Sin margen bruto positivo: "+risks.map(p=>p.name).join(", ")+". Podés continuar igualmente.":"",low.length?"Margen reducido: "+low.map(p=>p.name).join(", ")+".":"",unknown.length?"Costo o margen no determinado: "+unknown.map(p=>p.name).join(", ")+".":"",noBenefit.length?"Sin rebaja en esta campaña: "+noBenefit.map(p=>p.name).join(", ")+".":"",overlap.length?"Otras campañas pueden aplicar un precio menor a: "+overlap.map(p=>p.name).join(", ")+".":""].filter(Boolean).join(" ")} cancelLabel="Seguir editando" confirmLabel="Confirmar" theme="light" isLoading={saving}/>
      <ConfirmDialog open={Boolean(toggling)} onCancel={()=>{if(!busyRef.current)setToggling(null);}} onConfirm={toggle} title={toggling?.enabled?'Pausar campaña':'Habilitar campaña'} description={toggling?.enabled?'La oferta dejará de aplicarse a nuevas ventas.':toggling?['La oferta se aplicará durante sus fechas de vigencia.',...productos.filter(p=>toggling.product_id===p.id||toggling.product_ids.includes(p.id)||toggling.category_ids.includes(p.categoryId)).flatMap(p=>{const cost=costReady&&costs.get(p.id)?.complete?costs.get(p.id)!.cost:null;const price=campaignOverlapPrice(campaigns,toggling,p.id,p.categoryId,p.currentPrice,toggling.id);const risk=campaignRisk(price,cost,marginReference??20);return risk.kind==='loss'||risk.kind==='break_even'?[p.name+': precio igual o inferior al costo.']:risk.kind==='unknown'?[p.name+': costo sin determinar.']:risk.kind==='low'?[p.name+': margen reducido.']:[];}),'Podés habilitarla igualmente.'].join(' '):''} confirmLabel={toggling?.enabled?'Pausar':'Habilitar'} theme="light" isLoading={saving}/>
      <ConfirmDialog open={Boolean(deleting)} onCancel={() => {if(!busyRef.current)setDeleting(null);}} onConfirm={remove}
        title="Eliminar campaña" description="¿Eliminar esta campaña definitivamente? Los pedidos históricos conservarán el precio que se cobró."
        confirmLabel="Eliminar" tone="danger" theme="light" isLoading={saving} />
    </div>
  );
}

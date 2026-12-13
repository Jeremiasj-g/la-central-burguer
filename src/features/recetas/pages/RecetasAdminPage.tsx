'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BadgeDollarSign,
  Beef,
  CheckCircle2,
  History,
  Plus,
  Save,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useProductos } from '@/features/productos/hooks/useProductos';
import { useIngredientes } from '@/features/ingredientes/hooks/useIngredientes';
import type { IngredientUnit } from '@/features/ingredientes/types/ingrediente.types';
import { useCategorias } from '@/features/categorias/hooks/useCategorias';
import { SearchableSelect } from '@/shared/components/ui/SearchableSelect';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { adminTabClass, adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { Button } from '@/shared/components/ui/Button';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { DataLoadError } from '@/shared/components/feedback/DataLoadError';
import { formatCurrency } from '@/shared/utils/format.utils';
import { cn } from '@/shared/utils/cn';
import { useRecetas } from '../hooks/useRecetas';
import { updateProductoReceta, recoverMissingProductCosts } from '../services/recetas.service';
import type { RecipeIngredient, RecipeProductComponent } from '../types/receta.types';
import { buildProductRecipeCosts, draftRecipeCost, wouldCreateRecipeCycle,ingredientLineCost,compatibleUnits,convertRecipeQuantity,validRecipeQuantity,validateRecipeDraft,recipeFingerprint,normalizeRecipeSearch } from '../utils/recipe-cost.utils';
import { RecipeHistoryModal } from '../components/RecipeHistoryModal';
import { RentabilidadOverview } from '../components/RentabilidadOverview';
import styles from './RecetasAdminPage.module.css';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';

const adminInputClass = '!h-10 !rounded-[11px] !border-neutral-300 !bg-white !px-3 !text-[13px] !font-normal !text-neutral-800 !shadow-none !placeholder:text-neutral-400 transition-all duration-200 hover:!border-neutral-400 focus:!border-[#d99536] focus:!bg-white focus:!ring-2 focus:!ring-[#d99536]/10';

function profitability(price: number, cost: number) {
  const grossProfit = price - cost;
  const marginPercent = price > 0 ? (grossProfit / price) * 100 : 0;
  const foodCostPercent = price > 0 ? (cost / price) * 100 : 0;
  const markup = cost > 0 ? price / cost : 0;
  return { grossProfit, marginPercent, foodCostPercent, markup };
}

function percent(value: number) {
  return `${value.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

function targetPrice(cost: number, targetMargin: number) {
  if (cost <= 0 || targetMargin >= 100) return 0;
  return Math.ceil(cost / (1 - targetMargin / 100));
}

export function RecetasAdminPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'editor'>('overview');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [costStatus, setCostStatus] = useState<'all' | 'complete' | 'pending'>('all');
  const [productId, setProductId] = useState('');
  const [draftIngredients, setDraftIngredients] = useState<RecipeIngredient[]>([]);
  const [draftComponents, setDraftComponents] = useState<RecipeProductComponent[]>([]);
  const [ingredientToAdd, setIngredientToAdd] = useState('');
  const [componentToAdd, setComponentToAdd] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmRecovery, setConfirmRecovery] = useState(false);
  const [historyProduct, setHistoryProduct] = useState<{ id: string; name: string } | null>(null);
  const [recovering, setRecovering] = useState(false);
  const busyRef=useRef(false);
  const [baseline,setBaseline]=useState({id:'',fingerprint:recipeFingerprint([],[])});
  const [editorPage,setEditorPage]=useState(1);
  const [overviewPage,setOverviewPage]=useState(1);
  const [overviewSort,setOverviewSort]=useState<{key:import('../components/RentabilidadOverview').SortKey;direction:'asc'|'desc'}>({key:'name',direction:'asc'});
  const [targetMargin,setTargetMargin]=useState<number|undefined>(20);

  const { productos, isLoading: productsLoading, error: productsError, refresh: refreshProducts } = useProductos({ active: 'all', available: 'all' });
  const { ingredientes, isLoading: ingredientsLoading, error: ingredientsError, refresh: refreshIngredients } = useIngredientes({ active: 'all' });
  const { categorias, isLoading:categoriesLoading,error: categoriesError, refresh: refreshCategories } = useCategorias({ active: 'all' });
  const { recetas, isLoading: recipesLoading, error: recipesError, refresh: refreshRecipes } = useRecetas();

  const ingredientById = useMemo(() => new Map(ingredientes.map((item) => [item.id, item])), [ingredientes]);
  const categoryById = useMemo(() => new Map(categorias.map((item) => [item.id, item])), [categorias]);
  const recipeByProductId = useMemo(() => new Map(recetas.map((item) => [item.productId, item])), [recetas]);
  const productById = useMemo(() => new Map(productos.map((item) => [item.id, item])), [productos]);
  const productCostById = useMemo(
    () => buildProductRecipeCosts(productos, recipeByProductId, ingredientById),
    [productos, recipeByProductId, ingredientById],
  );

  const filteredProducts = useMemo(() => {
    const normalized = normalizeRecipeSearch(search);
    return productos.filter((product) => {
      if (categoryId !== 'all' && product.categoryId !== categoryId) return false;
      const complete = productCostById.get(product.id)?.complete ?? false;
      if (costStatus === 'complete' && !complete) return false;
      if (costStatus === 'pending' && complete) return false;
      if (!normalized) return true;
      const category = categoryById.get(product.categoryId)?.name ?? '';
      return [product.name, product.description, category].some((value) => normalizeRecipeSearch(value??'').includes(normalized));
    });
  }, [categoryById, categoryId, costStatus, productCostById, productos, search]);

  const selectedProduct = productById.get(productId) ?? null;
  const selectedRecipe = recipeByProductId.get(productId);
  const savedRows=useMemo(()=>selectedRecipe?.ingredients??(selectedProduct?.ingredientIds??[]).map(ingredientId=>({id:productId+'-'+ingredientId,productId,ingredientId,quantity:0,unit:ingredientById.get(ingredientId)?.unit??'unidad' as IngredientUnit})),[selectedRecipe,selectedProduct,productId,ingredientById]);
  const savedComponents=useMemo(()=>selectedRecipe?.components??[],[selectedRecipe]);
  const savedFingerprint=recipeFingerprint(savedRows,savedComponents);
  const draftFingerprint=recipeFingerprint(draftIngredients,draftComponents);
  const hasRecipeChanges=baseline.id===productId&&baseline.fingerprint!==draftFingerprint;
  const externalChange=hasRecipeChanges&&baseline.fingerprint!==savedFingerprint;
  const requestNavigation=useAdminUnsavedChanges(hasRecipeChanges||saving||recovering);
  const ready=!productsLoading&&!ingredientsLoading&&!recipesLoading&&!categoriesLoading&&!productsError&&!ingredientsError&&!recipesError&&!categoriesError;

  useEffect(()=>{
    if(!ready||hasRecipeChanges||busyRef.current)return;
    if(!productId||!selectedProduct||!filteredProducts.some(p=>p.id===productId))setProductId(filteredProducts[0]?.id??'');
  },[ready,productId,selectedProduct,filteredProducts,hasRecipeChanges]);
  useEffect(()=>{
    if(!ready||busyRef.current||hasRecipeChanges)return;
    if(baseline.id===productId&&baseline.fingerprint===savedFingerprint)return;
    setDraftIngredients(savedRows.map(row=>({...row})));
    setDraftComponents(savedComponents.map(row=>({...row})));
    setBaseline({id:productId,fingerprint:savedFingerprint});
    setIngredientToAdd('');setComponentToAdd('');
  },[ready,productId,baseline,savedRows,savedComponents,savedFingerprint,hasRecipeChanges]);
  function discardDraft(){
    setDraftIngredients(savedRows.map(row=>({...row})));setDraftComponents(savedComponents.map(row=>({...row})));
    setBaseline({id:productId,fingerprint:savedFingerprint});setIngredientToAdd('');setComponentToAdd('');
  }
  function navigate(action:()=>void){
    if(busyRef.current)return;
    requestNavigation(()=>{discardDraft();action();});
  }
  function changeFilters(action:()=>void){
    navigate(()=>{action();setOverviewPage(1);setEditorPage(1);});
  }
  const safeEditorPage=Math.min(editorPage,Math.max(1,Math.ceil(filteredProducts.length/10)));

  const productAnalytics = useMemo(() => productos.map((product) => {
    const savedCost = productCostById.get(product.id) ?? { cost: 0, complete: false };
    return { product, rows: recipeByProductId.get(product.id)?.ingredients ?? [],
      cost: savedCost.cost, complete: savedCost.complete,
      ...profitability(product.currentPrice, savedCost.cost) };
  }), [productos, recipeByProductId, productCostById]);

  const analyticsByProductId = useMemo(() => new Map(productAnalytics.map((item) => [item.product.id, item])), [productAnalytics]);
  const filteredProductIds = useMemo(() => new Set(filteredProducts.slice((safeEditorPage-1)*10,safeEditorPage*10).map((product) => product.id)), [filteredProducts]);
  const overviewRows = useMemo(() => productAnalytics.filter(({ product }) => filteredProductIds.has(product.id)), [productAnalytics, filteredProductIds]);
  const completeAnalytics = productAnalytics.filter((item) => item.complete);
  const pricedAnalytics=completeAnalytics.filter(item=>item.product.currentPrice>0);
  const incompleteRecipes = productAnalytics.filter((item) => !item.complete).length;
  const averageMargin = pricedAnalytics.length ? pricedAnalytics.reduce((sum, item) => sum + item.marginPercent, 0) / pricedAnalytics.length : 0;
  const averageFoodCost = pricedAnalytics.length ? pricedAnalytics.reduce((sum, item) => sum + item.foodCostPercent, 0) / pricedAnalytics.length : 0;
  const bestMargin = pricedAnalytics.length ? [...pricedAnalytics].sort((a, b) => b.marginPercent - a.marginPercent)[0] : null;

  const currentCostResult = draftRecipeCost(draftIngredients, draftComponents, ingredientById, productCostById);
  const currentCost = currentCostResult.cost;
  const currentComplete = currentCostResult.complete;
  const currentProfitability = profitability(selectedProduct?.currentPrice ?? 0, currentCost);
  const selectedIngredientIds = new Set(draftIngredients.map(item => item.ingredientId));
  const addableIngredients = ingredientes.filter(item => item.active && !selectedIngredientIds.has(item.id));
  const selectedComponentIds = new Set(draftComponents.map(item => item.componentProductId));
  const addableProducts = productos.filter(item =>
    item.id !== productId
    && item.active && !selectedComponentIds.has(item.id)
    && productCostById.get(item.id)?.complete
    && !wouldCreateRecipeCycle(productId,item.id,recipeByProductId)
  );

  function updateDraftIngredient(id: string, patch: Partial<RecipeIngredient>) {
    setDraftIngredients((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function addIngredient() {
    if (busyRef.current||!selectedProduct || !addableIngredients.some(i=>i.id===ingredientToAdd)) return;
    const ingredient = ingredientById.get(ingredientToAdd);
    if (!ingredient) return;
    setDraftIngredients((current) => [...current, {
      id: crypto.randomUUID(),
      productId: selectedProduct.id,
      ingredientId: ingredient.id,
      quantity: 0,
      unit: ingredient.unit,
    }]);
    setIngredientToAdd('');
  }

  function updateDraftComponent(id: string, quantity: number) {
    setDraftComponents(current => current.map(item =>
      item.id === id ? { ...item, quantity } : item));
  }

  function addProductComponent() {
    if (busyRef.current||!selectedProduct || !componentToAdd ||
        !addableProducts.some(item => item.id === componentToAdd)) return;
    setDraftComponents(current => [...current, {
      id: crypto.randomUUID(), productId: selectedProduct.id,
      componentProductId: componentToAdd, quantity: 1,
    }]);
    setComponentToAdd('');
  }

  async function saveRecipe() {
    if(!selectedProduct||!hasRecipeChanges||busyRef.current||!ready)return;
    if(externalChange){toast.error('La receta cambió en otro lugar. Descartá el borrador y revisá los datos antes de guardar.');return;}
    const issue=validateRecipeDraft(draftIngredients,draftComponents,ingredientById);
    if(issue){toast.warning(issue);return;}
    busyRef.current=true;setSaving(true);
    try {
      await updateProductoReceta({
        productId: selectedProduct.id,
        ingredients: draftIngredients,
        components: draftComponents,
        packagingCost: 0,
        extraCost: 0,
      });
      setBaseline({id:productId,fingerprint:draftFingerprint});
      await refreshRecipes();
      toast.success('Receta y costos actualizados correctamente.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar la receta.');
    } finally {
      busyRef.current=false;setSaving(false);
    }
  }

  async function recoverCosts() {
    if (!selectedProduct || !currentComplete || hasRecipeChanges || busyRef.current||!ready) return;
    busyRef.current=true;
    try {
      setRecovering(true);
      const count = await recoverMissingProductCosts(selectedProduct.id);
      setConfirmRecovery(false);
      toast.success(count > 0
        ? `Se completaron ${count} líneas de ventas pendientes en Reportes.`
        : 'No había ventas pendientes de costear para esta receta.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron recuperar los costos.');
    } finally {
      busyRef.current=false;setRecovering(false);
    }
  }

  const loading = productsLoading || ingredientsLoading || recipesLoading||categoriesLoading;
  const busy=saving||recovering;
  const validPrice=Boolean(selectedProduct&&selectedProduct.currentPrice>0);
  const error = productsError ?? ingredientsError ?? categoriesError ?? recipesError;

  return (
    <div className="catalog-wallet min-w-0 pb-8">
      <header className="mb-6 flex flex-col gap-3 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-.045em] text-neutral-950 sm:text-[34px]">
            Costos y rentabilidad
          </h1>
        </div>
      </header>

      <div role="tablist" aria-label="Vistas de recetas y rentabilidad" className={adminTabListClass+' mb-6'} onKeyDown={event=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)||busy)return;
        const tabs=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const index=tabs.indexOf(event.target as HTMLButtonElement);
        if(index<0)return;
        event.preventDefault();
        const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
        tabs[next]?.focus();
      }}>
        {([['overview','Análisis general'],['editor','Editor de recetas']] as const).map(([id,label])=>(
          <button key={id} type="button" role="tab" id={'recipe-tab-'+id}
            aria-selected={activeTab===id} aria-controls="recipe-active-panel"
            tabIndex={activeTab===id?0:-1} disabled={busy}
            onClick={()=>{if(activeTab!==id)navigate(()=>setActiveTab(id));}}
            className={adminTabClass(activeTab===id)+' disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-offset-[-3px]'}>
            {label}
          </button>
        ))}
      </div>

      <div id="recipe-active-panel" role="tabpanel" aria-labelledby={'recipe-tab-'+activeTab} className="min-w-0">

      <section aria-label="Indicadores de rentabilidad" aria-busy={loading} className="mb-5 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="relative flex min-h-[156px] min-w-0 flex-col justify-between overflow-hidden rounded-[20px] bg-[#191b20] p-5 text-white">
          <div className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-[#e9a349]/[.13] blur-[38px]" aria-hidden="true" />
          <div className="relative flex items-start justify-between gap-3">
            <p className="text-[12px] font-medium text-white/60">Margen bruto promedio</p>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-white/[.075] text-[#f5b55a]">
              <TrendingUp size={17} strokeWidth={1.8} />
            </span>
          </div>
          <div className="relative mt-3">
            <p className="break-words text-[clamp(2rem,3vw,2.5rem)] font-semibold leading-none tracking-[-.055em] tabular-nums">
              {!loading&&!error&&pricedAnalytics.length ? percent(averageMargin) : '—'}
            </p>
            <p className="mt-2 text-[11px] leading-4 text-white/45">Precio de venta menos costo de ingredientes</p>
          </div>
        </div>
        <MetricCard label="Recetas incompletas" value={loading||error?'—':String(incompleteRecipes)} helper="Sin receta válida o con costos pendientes" icon={AlertCircle} />
        <MetricCard label="Productos costeados" value={loading||error?'—':String(completeAnalytics.length) + ' / ' + String(productos.length)} helper="Con cantidades y costos completos" icon={CheckCircle2} />
        <MetricCard label="Food cost promedio" value={!loading&&!error&&pricedAnalytics.length ? percent(averageFoodCost) : '—'} helper="Participación de ingredientes en el precio" icon={Beef} />
        <MetricCard label="Mejor margen" value={!loading&&!error&&bestMargin ? percent(bestMargin.marginPercent) : '—'} helper={bestMargin?.product.name ?? 'Sin recetas completas'} icon={BadgeDollarSign} />
      </section>

      <div className="mb-6 flex items-start gap-2.5 rounded-[13px] border border-[#eedfc6] bg-[#fbf7ef] px-3.5 py-3 text-[#806135] sm:px-4">
        <AlertCircle className="mt-0.5 shrink-0" size={16} strokeWidth={1.8} />
        <p className="text-[11px] leading-[1.65]">
          <strong className="font-semibold">Los márgenes son brutos.</strong> Solo contemplan ingredientes; no incluyen mano de obra,
          gas, electricidad, impuestos, comisiones, packaging ni otros gastos indirectos.
        </p>
      </div>

      <div className="mb-5 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative min-w-0 flex-1 sm:max-w-[440px]"><label htmlFor="recipe-product-search" className="sr-only">Buscar producto</label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-neutral-400" size={17} strokeWidth={1.8} />
          <Input
            id="recipe-product-search" aria-label="Buscar producto"
            className={adminInputClass + ' !pl-10'}
            value={search}
            disabled={busy} onChange={(event) => {const value=event.target.value;changeFilters(()=>setSearch(value));}}
            placeholder="Buscar productos..."
          />
        </div>
        <div className="w-full min-w-0 sm:w-[240px]">
          <Select
            aria-label="Filtrar rentabilidad por categoría"
            variant="light"
            className="!h-10 !rounded-[11px] !border-neutral-300 !bg-white !text-[13px] !font-normal !shadow-none"
            value={categoryId}
            options={[{ value: 'all', label: 'Todas las categorías' }, ...categorias.map((category) => ({ value: category.id, label: category.name }))]}
            disabled={busy} onValueChange={v=>changeFilters(()=>setCategoryId(v))}
          />
        </div>
        <div role="group" aria-label="Filtrar por estado de costeo" className={adminTabListClass+' w-full min-w-0 sm:w-auto'}>
          {([
            { id: 'all', label: 'Todos' },
            { id: 'complete', label: 'Costeados' },
            { id: 'pending', label: 'Pendientes' },
          ] as const).map(option => (
            <button key={option.id} type="button" aria-pressed={costStatus === option.id}
              disabled={busy} onClick={() => {if(costStatus!==option.id)changeFilters(()=>setCostStatus(option.id));}}
              className={adminTabClass(costStatus === option.id)+' flex-1 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-offset-[-3px] sm:flex-none'}>
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {(search||categoryId!=='all'||costStatus!=='all')&&<button type="button" disabled={busy} className="mb-3 text-xs font-medium text-central-ember underline-offset-2 hover:underline focus-visible:outline-central-orange" onClick={()=>changeFilters(()=>{setSearch('');setCategoryId('all');setCostStatus('all');})}>Limpiar filtros</button>}
      {error ? (
        <DataLoadError
          message={error}
          onRetry={async () => { await Promise.all([refreshProducts(), refreshIngredients(), refreshCategories(), refreshRecipes()]); }}
        />
      ) : loading ? (
        <RecipeLoadingSkeleton editor={activeTab==='editor'}/>
      ) : activeTab === 'overview' ? (
        <RentabilidadOverview
          items={overviewRows} page={overviewPage} onPageChange={setOverviewPage} sort={overviewSort} onSortChange={setOverviewSort} targetMargin={targetMargin} onMarginChange={setTargetMargin}
          categoryById={categoryById}
          onEdit={(id) => {
            navigate(() => { setProductId(id);setEditorPage(Math.max(1,Math.floor(filteredProducts.findIndex(p=>p.id===id)/10)+1)); setActiveTab('editor'); });
          }}
        />
      ) : (
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[330px_minmax(0,1fr)] 2xl:grid-cols-[350px_minmax(0,1fr)]">
          <section aria-label="Listado de productos" className="min-w-0 overflow-hidden rounded-[20px] border border-neutral-200/70 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold tracking-[-.025em] text-neutral-900">Productos</h2>
                <p className="mt-0.5 text-[11px] text-neutral-400">Seleccioná una receta para editarla</p>
              </div>
              <span className="shrink-0 rounded-full bg-[#f4f4f5] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-neutral-500">
                {filteredProducts.length}
              </span>
            </div>
            <div className="custom-scrollbar max-h-[600px] space-y-1 overflow-y-auto p-2.5 xl:max-h-[800px]">
              {filteredProducts.length ? filteredProducts.map((product) => {
                const analytics = analyticsByProductId.get(product.id);
                const active = product.id === productId;
                return (
                  <button key={product.id} type="button" aria-pressed={active}
                    disabled={busy} onClick={() => {if(product.id!==productId)navigate(()=>setProductId(product.id));}}
                    className={cn(
                      'group relative block w-full min-w-0 rounded-[13px] px-3 py-3 text-left outline-offset-2 transition-[background-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-[#d99536]',
                      active ? 'bg-[#fcf5e9]' : 'hover:bg-[#f7f7f8]',
                    )}>
                    {active ? <span aria-hidden="true" className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full bg-[#d99536]" /> : null}
                    <div className="flex min-w-0 gap-3">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[11px] bg-neutral-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold leading-5 text-neutral-900">{product.name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-neutral-400">{categoryById.get(product.categoryId)?.name ?? 'Sin categoría'}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className={cn('inline-flex items-center gap-1.5 text-[10px] font-medium', analytics?.complete ? 'text-emerald-700' : 'text-amber-700')}>
                            <span className={cn('h-1.5 w-1.5 rounded-full', analytics?.complete ? 'bg-emerald-500' : 'bg-amber-400')} />
                            {analytics?.complete ? 'Costeado' : 'Pendiente'}
                          </span>
                          {analytics?.complete&&product.currentPrice>0 ? <span className="text-[10px] font-medium text-neutral-500">Margen {percent(analytics.marginPercent)}</span> : null}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-neutral-200/60 pt-2.5">
                      <SmallValue label="Precio de venta" value={formatCurrency(product.currentPrice)} />
                      <SmallValue label="Costo receta" value={analytics?.complete ? formatCurrency(analytics.cost) : analytics?.cost ? 'Parcial '+formatCurrency(analytics.cost) : '—'} />
                    </div>
                  </button>
                );
              }) : (
                <div className="px-4 py-12 text-center">
                  <Search size={23} className="mx-auto text-neutral-300" />
                  <p className="mt-3 text-[13px] font-medium text-neutral-700">Sin coincidencias</p>
                  <p className="mt-1 text-[11px] text-neutral-400">Probá con otro nombre o categoría.</p>
                </div>
              )}
            </div><TablePagination page={safeEditorPage} pageSize={10} totalItems={filteredProducts.length} onPageChange={setEditorPage}/>
          </section>

          {selectedProduct && baseline.id===productId ? (
            <section aria-label="Editor de rentabilidad de receta" className="min-w-0 overflow-hidden rounded-[20px] border border-neutral-200/70 bg-white">
              <div className="flex min-w-0 flex-col gap-4 border-b border-neutral-100 px-4 py-4 sm:px-6 sm:py-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="h-[58px] w-[58px] shrink-0 overflow-hidden rounded-[13px] bg-neutral-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={selectedProduct.imageUrl} alt="" className="h-full w-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-[#bd7e26]">{categoryById.get(selectedProduct.categoryId)?.name ?? 'Producto'}</p>
                    <h2 className="mt-0.5 break-words text-[18px] font-semibold leading-[1.2] tracking-[-.035em] text-neutral-950 sm:text-[20px]">{selectedProduct.name}</h2>
                    <p className="mt-1 text-[11px] text-neutral-400">Editá cantidades y unidades de la receta</p>
                  </div>
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <Button type="button" variant="secondary" disabled={busy || !ready || hasRecipeChanges}
                    title={hasRecipeChanges ? 'Guardá o descartá los cambios antes de consultar el historial' : 'Consultar versiones de la receta'}
                    onClick={() => setHistoryProduct({ id: selectedProduct.id, name: selectedProduct.name })}
                    className="!h-10 !w-full !rounded-[11px] !border-neutral-200 !px-3 !text-[12px] !font-medium !shadow-none sm:!w-auto">
                    <History size={15} strokeWidth={1.8} /> Historial
                  </Button>
                  {selectedProduct.isPromotion && currentComplete && !hasRecipeChanges ? (
                    <Button type="button" variant="secondary" onClick={() => setConfirmRecovery(true)}
                      disabled={busy||!ready}
                      className="!h-10 !w-full !rounded-[11px] !border-neutral-200 !px-3 !text-[12px] !font-medium !shadow-none sm:!w-auto">
                      Completar costos históricos
                    </Button>
                  ) : null}
                  <Button type="submit" form="recipe-editor-form" disabled={busy || !hasRecipeChanges || externalChange||!ready}
                    className="!h-10 !w-full !rounded-[11px] !px-4 !text-[12px] !font-semibold !shadow-none sm:!w-auto">
                    <Save size={15} strokeWidth={1.9} /> {saving ? 'Guardando...' : 'Guardar receta'}
                  </Button>
                </div>
              </div>

              {externalChange&&<div role="alert" className="px-5 py-3 text-xs text-amber-800">La receta guardada cambió mientras editabas. <button type="button" className="underline" onClick={()=>navigate(()=>{})}>Descartar borrador y cargar la última versión</button>.</div>}
              <div className="grid min-w-0 grid-cols-2 gap-px border-b border-neutral-100 bg-neutral-100 md:grid-cols-3 2xl:grid-cols-5">
                <ProfitCell label="Precio de venta" value={formatCurrency(selectedProduct.currentPrice)} />
                <ProfitCell label="Costo receta" value={formatCurrency(currentCost)} helper={currentComplete ? 'Costo completo' : 'Parcial · faltan datos'} />
                <ProfitCell label="Ganancia bruta / u." value={currentComplete&&validPrice ? formatCurrency(currentProfitability.grossProfit) : "—"} />
                <ProfitCell label="Margen bruto" value={currentComplete&&validPrice ? percent(currentProfitability.marginPercent) : '—'} highlight />
                <ProfitCell label="Food cost" value={currentComplete&&validPrice ? percent(currentProfitability.foodCostPercent) : '—'} helper={currentComplete && validPrice && currentProfitability.markup ? currentProfitability.markup.toFixed(2) + 'x sobre costo' : undefined} />
              </div>

              <form id="recipe-editor-form" onSubmit={event=>{event.preventDefault();void saveRecipe();}}><fieldset disabled={busy} className="min-w-0 px-4 py-5 sm:px-6 sm:py-6">
                <div className="mb-4 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold tracking-[-.025em] text-neutral-900">Ingredientes de la receta</h3>

                  </div>
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="min-w-0 sm:w-[210px]">
                      <SearchableSelect
                        aria-label="Agregar ingrediente a la receta"
                        className="!h-10 !rounded-[11px] !border-neutral-300 !bg-white !text-[13px] !font-normal !shadow-none"
                        value={ingredientToAdd}
                        options={addableIngredients.map((ingredient) => ({ value: ingredient.id, label: ingredient.name }))}
                        onValueChange={setIngredientToAdd}
                        placeholder="Elegir ingrediente"
                        searchPlaceholder="Buscar ingrediente..."
                        emptyMessage="No quedan ingredientes disponibles."
                      />
                    </div>
                    <Button type="button" variant="secondary" onClick={addIngredient} disabled={busy||!ingredientToAdd}
                      className="!h-10 !rounded-[11px] !border-neutral-200 !px-3 !text-[12px] !font-medium !shadow-none">
                      <Plus size={15} strokeWidth={1.9} /> Agregar
                    </Button>
                  </div>
                </div>

                {draftIngredients.length ? (
                  <div className={styles.recipeLedger}>
                    <div aria-hidden="true" className={styles.recipeHeader}>
                      <span>Ingrediente</span>
                      <span>Cantidad</span>
                      <span>Unidad</span>
                      <span>Costo base</span>
                      <span>Costo en receta</span>
                      <span />
                    </div>
                    <div className={styles.recipeRows}>
                      {draftIngredients.map((row) => {
                        const ingredient = ingredientById.get(row.ingredientId);
                        const lineCost = ingredientLineCost(row, ingredient);
                        const allowed=compatibleUnits(ingredient?.unit??row.unit);
                        const unitOptions=[...(!allowed.includes(row.unit)?[{value:row.unit,label:row.unit+' (incompatible)',disabled:true}]:[]),...allowed.map(unit=>({value:unit,label:unit}))];
                        const ingredientName = ingredient?.name ?? 'Ingrediente no disponible';
                        const incompatible=!!ingredient&&!compatibleUnits(ingredient.unit).includes(row.unit);

                        return (
                          <div key={row.id} className={styles.recipeRow}>
                            <div className={styles.ingredient}>
                              <p className={styles.ingredientName} title={ingredientName}>{ingredientName}</p>
                              <p className={styles.ingredientHint}>
                                {incompatible?'Unidad incompatible · corregir':ingredient&&ingredient.unitCost>0 ? formatCurrency(ingredient.unitCost) + ' / ' + ingredient.unit : 'Sin costo base'}
                              </p>
                            </div>

                            <div className={styles.recipeFields}>
                              <label className={styles.quantityField}>
                                <span className={styles.fieldLabel}>Cantidad</span>
                                <NumericInput
                                  aria-label={'Cantidad de ' + ingredientName}
                                  kind="decimal" disabled={busy} min={0} max={99999999.9999} maxDecimals={4}
                                  value={row.quantity}
                                  onValueChange={(value) => updateDraftIngredient(row.id, { quantity: value ?? 0 })}
                                  placeholder="Ej.: 1,5"
                                  className={adminInputClass + ' !h-9 !bg-white'}
                                />
                              </label>
                              <div className={styles.unitField}>
                                <span className={styles.fieldLabel}>Unidad</span>
                                <Select
                                  aria-label={'Unidad para ' + ingredientName}
                                  variant="light" disabled={busy} value={row.unit} options={unitOptions}
                                  className="!h-9 !rounded-[10px] !border-neutral-300 !bg-white !text-[12px] !font-normal !shadow-none"
                                  onValueChange={unit=>{const next=unit as IngredientUnit;const converted=convertRecipeQuantity(row.quantity,row.unit,next);if(converted!==null&&!validRecipeQuantity(converted,4,true)){toast.warning('La cantidad no se puede representar con esa unidad y cuatro decimales. Conservá la unidad actual.');return;}const quantity=converted??0;updateDraftIngredient(row.id,{unit:next,quantity});if(row.quantity>0&&converted===null)toast.warning('Ingresá la cantidad correspondiente a la nueva unidad.');}}
                                />
                              </div>
                              <div className={styles.baseCostField}>
                                <span className={styles.fieldLabel}>Costo base</span>
                                <p className={styles.baseCostValue}>
                                  {ingredient ? formatCurrency(ingredient.unitCost) + ' / ' + ingredient.unit : '—'}
                                </p>
                              </div>
                              <div className={styles.lineCostField}>
                                <span className={styles.fieldLabel}>Costo en receta</span>
                                <p className={cn(styles.lineCostValue, !(lineCost !== null && lineCost > 0) && styles.pendingCost)}>
                                  {incompatible?'Unidad incompatible':row.quantity<=0?'Cantidad pendiente':lineCost !== null && lineCost > 0 ? formatCurrency(lineCost) : ingredient ? (
                                    <a href={`/admin/ingredientes?editar=${encodeURIComponent(ingredient.id)}`} target="_blank" rel="noopener noreferrer"
                                      title={`Abrir ${ingredient.name} para definir su costo`}
                                      className="inline-flex items-center rounded-[5px] underline decoration-current/40 underline-offset-2 transition-colors hover:text-[#9c5b10] hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d99536]">
                                      A definir ↗
                                    </a>
                                  ) : 'A definir'}
                                </p>
                              </div>
                            </div>

                            <button type="button"
                              disabled={busy} onClick={() => setDraftIngredients((current) => current.filter((item) => item.id !== row.id))}
                              aria-label={'Quitar ' + ingredientName}
                              title={'Quitar ' + ingredientName}
                              className={styles.removeButton}>
                              <Trash2 size={15} strokeWidth={1.8} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[15px] border border-dashed border-neutral-200 bg-[#fafafb] px-5 py-10 text-center">
                    <Beef className="mx-auto text-neutral-300" size={28} strokeWidth={1.7} />
                    <p className="mt-3 text-[13px] font-semibold text-neutral-700">{draftComponents.length ? "Sin ingredientes adicionales" : "Sin ingredientes cargados"}</p>

                  </div>
                )}

                <div className="mt-7 border-t border-neutral-100 pt-5">
                  <div className="mb-4 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-[15px] font-semibold tracking-[-.025em] text-neutral-900">Productos de la receta</h3>
                    <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                      <div className="min-w-0 sm:w-[250px]">
                        <SearchableSelect
                          aria-label="Agregar producto costeado a la receta"
                          className="!h-10 !rounded-[11px] !border-neutral-300 !bg-white !text-[13px] !font-normal !shadow-none"
                          value={componentToAdd}
                          options={addableProducts.map(product => ({ value: product.id, label: product.name }))}
                          onValueChange={setComponentToAdd}
                          placeholder="Elegir producto costeado"
                          searchPlaceholder="Buscar producto..."
                          emptyMessage="No hay más productos costeados disponibles."
                        />
                      </div>
                      <Button type="button" variant="secondary" onClick={addProductComponent}
                        disabled={busy||!componentToAdd || !addableProducts.some(p => p.id === componentToAdd)}
                        className="!h-10 !rounded-[11px] !border-neutral-200 !px-3 !text-[12px] !font-medium !shadow-none">
                        <Plus size={15} strokeWidth={1.9} /> Agregar
                      </Button>
                    </div>
                  </div>

                  {draftComponents.length ? (
                    <div className={styles.recipeLedger}>
                      <div aria-hidden="true" className={styles.recipeHeader}>
                        <span>Producto</span><span>Cantidad</span><span>Unidad</span>
                        <span>Costo / u.</span><span>Costo en receta</span><span />
                      </div>
                      <div className={styles.recipeRows}>
                        {draftComponents.map(row => {
                          const component = productById.get(row.componentProductId);
                          const detail = productCostById.get(row.componentProductId);
                          const name = component?.name ?? 'Producto no disponible';
                          const valid = Boolean(detail?.complete && row.quantity > 0);
                          return (
                            <div key={row.id} className={styles.recipeRow}>
                              <div className={styles.ingredient}>
                                <p className={styles.ingredientName} title={name}>{name}</p>
                                <p className={styles.ingredientHint}>
                                  {detail?.complete ? 'Receta costeada' : 'Costo pendiente · revisar receta del producto'}
                                </p>
                              </div>
                              <div className={styles.recipeFields}>
                                <label className={styles.quantityField}>
                                  <span className={styles.fieldLabel}>Cantidad</span>
                                  <NumericInput
                                    aria-label={'Unidades de ' + name}
                                    kind="decimal" disabled={busy} min={0.001} max={999999999.999} maxDecimals={3}
                                    value={row.quantity}
                                    onValueChange={value => updateDraftComponent(row.id, value ?? 0)}
                                    placeholder="Ej.: 1,5"
                                    className={adminInputClass + ' !h-9 !bg-white'}
                                  />
                                </label>
                                <div className={styles.unitField}>
                                  <span className={styles.fieldLabel}>Unidad</span>
                                  <p className={styles.baseCostValue}>unidad</p>
                                </div>
                                <div className={styles.baseCostField}>
                                  <span className={styles.fieldLabel}>Costo / u.</span>
                                  <p className={styles.baseCostValue}>{detail?.complete ? formatCurrency(detail.cost) : '—'}</p>
                                </div>
                                <div className={styles.lineCostField}>
                                  <span className={styles.fieldLabel}>Costo en receta</span>
                                  <p className={cn(styles.lineCostValue, !valid && styles.pendingCost)}>
                                    {valid && detail ? formatCurrency(detail.cost * row.quantity) : 'A definir'}
                                  </p>
                                </div>
                              </div>
                              <button type="button"
                                disabled={busy} onClick={() => setDraftComponents(current => current.filter(item => item.id !== row.id))}
                                aria-label={'Quitar ' + name}
                                title={'Quitar ' + name}
                                className={styles.removeButton}>
                                <Trash2 size={15} strokeWidth={1.8} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="py-2 text-[12px] text-neutral-400">
                      Agregá productos ya costeados si la preparación es una promoción o combo.
                    </p>
                  )}
                </div>

                <div className="mt-7 border-t border-neutral-100 pt-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[14px] font-semibold text-neutral-900">Precios de referencia</h3>
                      <p className="mt-1 text-[11px] text-neutral-500">Precio sugerido para distintos márgenes brutos</p>
                    </div>
                    
                  </div>
                  <div className="grid min-w-0 gap-2.5 sm:grid-cols-3">
                    {[40, 50, 60].map((target) => (
                      <div key={target} className="min-w-0 rounded-[13px] bg-[#f6f6f7] p-3.5 sm:p-4">
                        <p className="text-[11px] font-medium text-neutral-500">{target}% de margen</p>
                        <p className="mt-2 break-words text-[clamp(1rem,2vw,1.3rem)] font-semibold leading-tight tracking-[-.035em] tabular-nums text-neutral-900">
                          {currentComplete ? formatCurrency(targetPrice(currentCost, target)) : '—'}
                        </p>
                        <p className="mt-2 text-[10px] text-neutral-400">Precio orientativo</p>
                      </div>
                    ))}
                  </div>
                </div>
              </fieldset></form>
            </section>
          ) : (
            <div className="rounded-[20px] border border-neutral-200/70 bg-white px-6 py-14 text-center">
              <Beef className="mx-auto text-neutral-300" size={27} />
              <p className="mt-3 text-[13px] font-medium text-neutral-700">Seleccioná un producto</p>
              <p className="mt-1 text-[11px] text-neutral-400">Elegí una receta del listado para ver sus costos.</p>
            </div>
          )}
        </div>
      )}
      </div>
      <RecipeHistoryModal product={historyProduct} onClose={() => setHistoryProduct(null)}
        onRestored={async () => {
          setHistoryProduct(null);
          toast.success('Versión de receta restaurada.');
          try { await Promise.all([refreshRecipes(), refreshProducts()]); }
          catch { toast.warning('La receta se restauró. Actualizá la página para ver los cambios.'); }
        }} />
      <ConfirmDialog
        open={confirmRecovery}
        title="Completar costos históricos"
        description="¿Confirmás que esta promoción se preparaba con exactamente la misma receta desde el 31/10/2026? Se calcularán únicamente las ventas válidas sin costo registrado. Las ventas ya costeadas no se modificarán."
        confirmLabel="Sí, completar costos"
        cancelLabel="Volver"
        theme="light"
        isLoading={recovering}
        onCancel={() => { if (!recovering) setConfirmRecovery(false); }}
        onConfirm={() => void recoverCosts()}
      />
    </div>
  );
}

function MetricCard({ label, value, helper, icon: Icon }: { label: string; value: string; helper: string; icon: React.ComponentType<{ size?: number; className?: string }> }) {
  return (
    <article className="flex min-h-[156px] min-w-0 flex-col justify-between rounded-[20px] border border-neutral-200/70 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-[12px] font-medium text-neutral-500">{label}</p>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-[#f6f6f7] text-[#b47a31]">
          <Icon size={17} />
        </span>
      </div>
      <div className="mt-3 min-w-0">
        <p className="break-words text-[clamp(1.5rem,2.25vw,1.95rem)] font-semibold leading-none tracking-[-.05em] tabular-nums text-neutral-950">{value}</p>
        <p className="mt-2 truncate text-[11px] leading-4 text-neutral-400" title={helper}>{helper}</p>
      </div>
    </article>
  );
}

function SmallValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-medium text-neutral-400">{label}</p>
      <p className="mt-1 truncate text-[12px] font-semibold tabular-nums text-neutral-800" title={value}>{value}</p>
    </div>
  );
}

function ProfitCell({ label, value, helper, highlight = false }: { label: string; value: string; helper?: string; highlight?: boolean }) {
  return (
    <div className={cn('min-w-0 bg-white px-3 py-4 sm:px-4', highlight && 'bg-[#fffaf1]')}>
      <p className="text-[10px] font-medium leading-4 text-neutral-500">{label}</p>
      <p className={cn('mt-1.5 break-words text-[clamp(1rem,1.45vw,1.3rem)] font-semibold leading-tight tracking-[-.035em] tabular-nums', highlight ? 'text-[#b77922]' : 'text-neutral-900')}>{value}</p>
      {helper ? <p className="mt-1 text-[10px] leading-4 text-neutral-400">{helper}</p> : null}
    </div>
  );
}

function RecipeLoadingSkeleton({editor}:{editor:boolean}){
  if(editor)return <div role="status" aria-label="Cargando editor de recetas" className="grid min-w-0 animate-pulse gap-4 motion-reduce:animate-none xl:grid-cols-[330px_minmax(0,1fr)] 2xl:grid-cols-[350px_minmax(0,1fr)]">
    <div className="rounded-[20px] border border-neutral-200/70 bg-white p-4"><div className="mb-4 h-5 w-28 rounded bg-neutral-100"/>{Array.from({length:5},(_,i)=><div key={i} className="mb-3 border-b border-neutral-100 pb-3"><div className="flex gap-3"><div className="h-12 w-12 rounded-[11px] bg-neutral-100"/><div className="flex-1 space-y-2"><div className="h-4 w-3/4 rounded bg-neutral-100"/><div className="h-3 w-1/2 rounded bg-neutral-100"/></div></div><div className="mt-3 h-6 rounded bg-neutral-100"/></div>)}</div>
    <div className="rounded-[20px] border border-neutral-200/70 bg-white p-4 sm:p-6"><div className="flex gap-3"><div className="h-[58px] w-[58px] rounded-[13px] bg-neutral-100"/><div className="flex-1 space-y-2"><div className="h-4 w-24 rounded bg-neutral-100"/><div className="h-5 w-2/3 rounded bg-neutral-100"/></div></div><div className="my-5 grid grid-cols-2 gap-2 md:grid-cols-5">{Array.from({length:5},(_,i)=><div key={i} className="h-16 rounded bg-neutral-100"/>)}</div><div className="mb-4 h-5 w-48 rounded bg-neutral-100"/>{Array.from({length:5},(_,i)=><div key={i} className="mb-2 h-16 rounded bg-neutral-100"/>)}</div>
  </div>;
  return <div role="status" aria-label="Cargando análisis de rentabilidad" className="min-w-0 animate-pulse space-y-4 motion-reduce:animate-none">
    <div className="rounded-[20px] border border-neutral-200/70 bg-white p-5"><div className="h-5 w-44 rounded bg-neutral-100"/><div className="mt-4 flex gap-2">{Array.from({length:5},(_,i)=><div key={i} className="h-8 w-12 rounded-full bg-neutral-100"/>)}</div><div className="mt-4 h-4 w-4/5 rounded bg-neutral-100"/></div>
    <div className="overflow-x-auto rounded-[20px] border border-neutral-200/70 bg-white"><div className="border-b border-neutral-100 p-4"><div className="h-5 w-40 rounded bg-neutral-100"/></div><table className="w-full min-w-[1100px] text-left"><thead className="bg-neutral-50"><tr>{['Producto','Estado','Costo receta','Precio venta','Ganancia/u.','Margen','Food cost','Precio objetivo','Diferencia','Acción'].map((label,i)=><th key={label} scope="col" className={'px-3 py-3 text-[10px] font-medium text-neutral-500 '+(i>1?'text-right':'')}>{label}</th>)}</tr></thead><tbody>{Array.from({length:10},(_,i)=><tr key={i} className="border-b border-neutral-100">{Array.from({length:10},(_,j)=><td key={j} className="px-3 py-3">{j===0?<div className="flex gap-2"><div className="h-10 w-10 rounded-[10px] bg-neutral-100"/><div className="flex-1 space-y-2"><div className="h-4 rounded bg-neutral-100"/><div className="h-3 w-2/3 rounded bg-neutral-100"/></div></div>:<div className={'rounded bg-neutral-100 '+(j===9?'h-8':'h-4')}/>}</td>)}</tr>)}</tbody></table><div className="h-14 bg-neutral-50"/></div>
  </div>;
}

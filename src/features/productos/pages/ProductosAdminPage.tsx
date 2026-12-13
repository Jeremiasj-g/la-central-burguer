'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { normalizeProductText,sortProducts,PRODUCT_PAGE_SIZE,type ProductSort,type ProductSortKey } from '../utils/product-admin.utils';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { isProductImagePlaceholder } from '../utils/productImage.utils';
import { getProductoById } from '../services/productos.service';
import { CheckCircle2, Eye, History, Package, Plus, RefreshCw, Search, Star, XCircle } from 'lucide-react';
import type { Product } from '../types/producto.types';
import { ProductPriceHistory } from '../components/ProductPriceHistory';
import { adminTabClass, adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { ProductoForm } from '../components/ProductoForm';
import { ProductoTable } from '../components/ProductoTable';
import { ProductoTableSkeleton } from '../components/ProductoTableSkeleton';
import { useProductoMutations } from '../hooks/useProductoMutations';
import { useProductos } from '../hooks/useProductos';
import { useCategorias } from '@/features/categorias/hooks/useCategorias';
import { useIngredientes } from '@/features/ingredientes/hooks/useIngredientes';
import { Button } from '@/shared/components/ui/Button';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { Input } from '@/shared/components/ui/Input';
import { Modal } from '@/shared/components/ui/Modal';
import { Select } from '@/shared/components/ui/Select';
import { DataLoadError } from '@/shared/components/feedback/DataLoadError';

const UNCATEGORIZED_FILTER = 'without_category';


type ProductFormValues = {
  name: string;
  description: string;
  imageUrl: string;
  categoryId: string;
  currentPrice: number;
  active: boolean;
  available: boolean;
  featured: boolean;
  isPromotion: boolean;
  ingredientIds: string[];
};

type PendingProductSave = {
  values: ProductFormValues;
  targetId: string | null;
  originalName: string | null;
};

type PendingAction = {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'default' | 'danger';
  run: () => Promise<unknown> | unknown;
};

export function ProductosAdminPage() {
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'catalog' | 'history'>('catalog');
  const [historyProduct, setHistoryProduct] = useState('all');
  function openHistory(productId = 'all') {
    setHistoryProduct(productId);
    setActiveTab('history');
  }
  const [page,setPage]=useState(1);
  const [sort,setSort]=useState<ProductSort>({key:'name',descending:false});
  const [dirty,setDirty]=useState(false);
  const [preparing,setPreparing]=useState(false);
  const requestNavigation=useAdminUnsavedChanges(dirty||preparing);
  const actionRef=useRef(false);
  const [categoryId, setCategoryId] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'disabled' | 'unavailable'>('all');
  const [editing, setEditing] = useState<Product | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [pendingFormValues, setPendingFormValues] = useState<PendingProductSave | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { categorias, isLoading: categoriesLoading, error: categoriesError, refresh: refreshCategories } = useCategorias({ active: 'all' });
  const { ingredientes, error: ingredientsError, refresh: refreshIngredients } = useIngredientes({ active: 'active' });
  // Cargar el catálogo completo una sola vez. La búsqueda local evita que PostgreSQL
  // ILIKE excluya términos con tildes (ej.: "clasica" / "clásica").
  const { productos, isLoading: productsLoading, error: productsError, refresh } = useProductos({ active: 'all', available: 'all' });
  const isLoading = productsLoading || categoriesLoading;
  const mutations = useProductoMutations(refresh);

  useEffect(() => {
    document.body.classList.add('products-wallet-active');
    return () => document.body.classList.remove('products-wallet-active');
  }, []);

  function requestAction(action: PendingAction) {
    setPendingAction(action);
  }

  async function confirmAction() {
    if (!pendingAction || actionRef.current) return;
    actionRef.current=true;
    try { await pendingAction.run(); setPendingAction(null); } catch { /* mutation displays the error; retain confirmation for retry */ } finally { actionRef.current=false; }
  }

  function openCreateProduct() {
    setEditing(null);
    setPendingFormValues(null);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditProduct(product: Product) {
    setEditing(product);
    setPendingFormValues(null);
    setFormError(null);
    setModalOpen(true);
  }

  function closeProductForm() {
    if (mutations.isSaving || preparing || pendingFormValues) return;
    requestNavigation(()=>{setDirty(false);setModalOpen(false);setEditing(null);setPendingFormValues(null);setFormError(null);});
  }

  async function editExistingById(productId: string) {
    try {
      const existing = await getProductoById(productId);
      if (!existing) throw new Error('El producto ya no se encuentra disponible para editar.');
      openEditProduct(existing);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No pudimos abrir ese producto.';
      setFormError(message);
      toast.error(message);
    }
  }

  async function confirmFormSave() {
    if (!pendingFormValues || mutations.isSaving || actionRef.current) return;
    actionRef.current=true;
    const { targetId, values } = pendingFormValues;
    try {
      // La operación queda fijada al abrir la confirmación: no depende de
      // posibles cambios del modal mientras se envía la solicitud.
      if (targetId) {
        const sameIngredients=JSON.stringify([...(editing?.ingredientIds??[])].sort())===JSON.stringify([...values.ingredientIds].sort());
        await mutations.update({ id: targetId, ...values, ingredientIds:sameIngredients?undefined:values.ingredientIds });
      }
      else await mutations.create(values);

      setPendingFormValues(null);
      setDirty(false);
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
    } catch (error) {
      setPendingFormValues(null);
      setFormError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios.');
    } finally {actionRef.current=false;}
  }

  const categoryById = useMemo(
    () => new Map(categorias.map((category) => [category.id, category.name])),
    [categorias],
  );

  // Detecta no sólo IDs vacíos sino también vínculos que ya no figuran en
  // el catálogo de categorías visible (p. ej. una categoría archivada).
  const isWithoutCategory = (product: Product) =>
    !product.categoryId || !categoryById.has(product.categoryId);

  // Inactivos incluye tanto desactivados como no disponibles.
  // Todas las condiciones se combinan; el buscador también considera la categoría.
  const normalizedSearch=normalizeProductText(search);
  const filteredProducts = productos.filter((product) => {
    if (categoryId === UNCATEGORIZED_FILTER && !isWithoutCategory(product)) return false;
    if (categoryId !== 'all' && categoryId !== UNCATEGORIZED_FILTER && product.categoryId !== categoryId) return false;
    if (statusFilter === 'active' && !(product.active && product.available)) return false;
    if (statusFilter === 'inactive' && product.active && product.available) return false;
    if (statusFilter === 'disabled' && product.active) return false;
    if (statusFilter === 'unavailable' && product.available) return false;
    const term = normalizedSearch;
    return !term || [product.name, product.description, categoryById.get(product.categoryId) ?? '']
      .some((text) => normalizeProductText(text).includes(term));
  });
  const activeCount = filteredProducts.filter((product) => product.active).length;
  const availableCount = filteredProducts.filter((product) => product.available).length;
  const featuredCount = filteredProducts.filter((product) => product.featured).length;
  const withoutRecipeCount = filteredProducts.filter((product) => !(product.ingredientIds?.length)).length;
  const withoutImageCount = filteredProducts.filter((product) => isProductImagePlaceholder(product.imageUrl)).length;
  const withoutCategoryCount = filteredProducts.filter(isWithoutCategory).length;
  const sorted=sortProducts(filteredProducts,sort,categoryById);
  const safePage=Math.min(page,Math.max(1,Math.ceil(sorted.length/PRODUCT_PAGE_SIZE)));
  const visible=sorted.slice((safePage-1)*PRODUCT_PAGE_SIZE,safePage*PRODUCT_PAGE_SIZE);
  function changeSort(key:ProductSortKey){setSort(s=>({key,descending:s.key===key?!s.descending:key==='price'||key==='ingredients'}));setPage(1);}
  const hasFilters = Boolean(search.trim()) || categoryId !== 'all' || statusFilter !== 'all';

  return (
    <div className="products-wallet min-w-0 pb-8">
      <div className="mb-6 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-.045em] text-neutral-950 sm:text-[34px]">Gestión de productos</h1>
          
        </div>
        {activeTab==='catalog' && <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={isLoading}
            title="Actualizar productos"
            aria-label="Actualizar productos"
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-[11px] border border-neutral-200 bg-white text-neutral-600 transition duration-200 hover:bg-neutral-50 hover:text-neutral-900 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={15} strokeWidth={1.8} className={isLoading ? 'animate-spin' : ''} />
          </button>
          <Button
            size="sm"
            className="!h-9 !rounded-[11px] !px-3 !text-[12px] !font-medium !shadow-none transition duration-200 active:scale-[.98]"
            onClick={openCreateProduct}
          >
            <Plus size={16} strokeWidth={1.9} /> Nuevo producto
          </Button>
        </div>}
      </div>

      <div className={adminTabListClass+' mb-5'} role="tablist" aria-label="Gestión de productos"
        onKeyDown={event=>{
          if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
          event.preventDefault();
          const next=event.key==='Home'?'catalog':event.key==='End'?'history':activeTab==='catalog'?'history':'catalog';
          setActiveTab(next);
          document.getElementById('product-tab-'+next)?.focus();
        }}>
        <button type="button" role="tab" id="product-tab-catalog" aria-selected={activeTab==='catalog'} aria-controls="product-catalog-panel" tabIndex={activeTab==='catalog'?0:-1} className={adminTabClass(activeTab==='catalog')} onClick={()=>setActiveTab('catalog')}>Productos</button>
        <button type="button" role="tab" id="product-tab-history" aria-selected={activeTab==='history'} aria-controls="product-history-panel" tabIndex={activeTab==='history'?0:-1} className={adminTabClass(activeTab==='history')} onClick={()=>setActiveTab('history')}><History size={15}/> Historial de precios</button>
      </div>
      <div id="product-history-panel" role="tabpanel" aria-labelledby="product-tab-history" hidden={activeTab!=='history'}>
        {activeTab==='history' && <ProductPriceHistory key={historyProduct} products={productos} initialProductId={historyProduct}/>}
      </div>
      <div id="product-catalog-panel" role="tabpanel" aria-labelledby="product-tab-catalog" hidden={activeTab!=='catalog'}>
      <section aria-label="Resumen del catálogo" className="relative mb-5 flex min-w-0 flex-col overflow-hidden rounded-[23px] bg-[#191b20] p-5 text-white shadow-[0_2px_8px_rgba(17,16,15,.07)] sm:p-6 xl:flex-row xl:items-end xl:justify-between">
        <span className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full bg-central-orange/10 blur-[60px]" aria-hidden="true" />
        <div className="relative min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-[12px] border border-white/10 bg-white/[.08]">
              <Package size={18} strokeWidth={1.7} className="text-white/80" />
            </span>
            <span className="text-[11px] font-medium uppercase tracking-[.12em] text-white/45">Tu catálogo</span>
          </div>
          <p className="mt-5 text-[12px] text-white/60">Productos en la vista actual</p>
          <p className="mt-1 text-[clamp(2.5rem,5vw,3.5rem)] font-semibold leading-none tracking-[-.055em] tabular-nums">
            {isLoading ? '—' : filteredProducts.length.toLocaleString('es-AR')}
          </p>
          <p className="mt-2 text-[11px] text-white/40">Los indicadores reflejan los filtros seleccionados.</p>
        </div>
        <div className="relative mt-6 grid min-w-0 grid-cols-2 gap-x-5 gap-y-5 border-t border-white/10 pt-5 sm:grid-cols-3 xl:mt-0 xl:w-[59%] xl:border-l xl:border-t-0 xl:pl-7 xl:pt-0">
          {([
            { label: 'Activos', value: activeCount, icon: CheckCircle2, color: 'text-[#c7f0d7]' },
            { label: 'Disponibles', value: availableCount, icon: Eye, color: 'text-white/85' },
            { label: 'Destacados', value: featuredCount, icon: Star, color: 'text-white/85' },
            { label: 'Sin ingredientes', value: withoutRecipeCount, icon: null, color: 'text-amber-200' },
            { label: 'Sin imagen', value: withoutImageCount, icon: null, color: 'text-amber-200' },
            { label: 'Sin categoría', value: withoutCategoryCount, icon: null, color: 'text-amber-200' },
          ] as const).map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="flex min-h-[62px] min-w-0 flex-col justify-start border-l border-white/10 pl-3 sm:pl-4">
              <div className="flex min-h-[17px] items-center gap-1.5 text-white/55">
                {Icon ? <Icon size={14} strokeWidth={1.8} className="shrink-0" aria-hidden="true" /> : <span className="inline-flex w-[14px] shrink-0 justify-center text-[13px] leading-none text-amber-300">!</span>}
                <span className="text-[11px] leading-4">{label}</span>
              </div>
              <p className={`mt-2 text-[24px] font-semibold leading-none tracking-[-.045em] tabular-nums ${color}`}>
                {isLoading ? '—' : value}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Filtros de productos" className="mb-5 min-w-0 rounded-[20px] border border-neutral-200/70 bg-white p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-[15px] font-semibold tracking-[-.025em] text-neutral-900">Encontrá un producto</h2>
          
        </div>
        <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_220px_200px]">
          <label className="min-w-0 md:col-span-2 xl:col-span-1">
            <span className="mb-1.5 block text-[11px] font-medium text-neutral-500">Buscar</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={16} strokeWidth={1.8} />
              <Input
                className="!h-10 !w-full !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !pl-10 !pr-3 !text-[12px] !font-normal !text-neutral-900 !shadow-none placeholder:!text-neutral-400 focus:!border-central-orange/45 focus:!bg-white"
                value={search}
                onChange={(event) => {setSearch(event.target.value);setPage(1);}}
                placeholder="Buscar producto"
              />
            </span>
          </label>
          <div className="min-w-0">
            <span className="mb-1.5 block text-[11px] font-medium text-neutral-500">Categoría</span>
            <Select
              aria-label="Filtrar productos por categoría"
              variant="light"
              value={categoryId}
              options={[
                { value: 'all', label: 'Todas las categorías' },
                { value: UNCATEGORIZED_FILTER, label: 'Sin categoría' },
                ...categorias.map((category) => ({ value: category.id, label: category.name })),
              ]}
              onValueChange={v=>{setCategoryId(v);setPage(1);}}
              className="!h-10 !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !text-[12px] !font-normal !shadow-none"
              contentClassName="!rounded-[13px] !shadow-[0_4px_14px_rgba(17,16,15,.08)]"
            />
          </div>
          <div className="min-w-0">
            <span className="mb-1.5 block text-[11px] font-medium text-neutral-500">Estado</span>
            <Select
              aria-label="Filtrar productos por estado"
              variant="light"
              value={statusFilter}
              options={[
                { value: 'all', label: 'Todos los estados' },
                { value: 'active', label: 'Activos y disponibles' },
                { value: 'inactive', label: 'Inactivos / no disponibles' },
                { value: 'disabled', label: 'Solo desactivados' },
                { value: 'unavailable', label: 'Solo no disponibles' },
              ]}
              onValueChange={(value) => {setStatusFilter(value as 'all' | 'active' | 'inactive' | 'disabled' | 'unavailable');setPage(1);}}
              className="!h-10 !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !text-[12px] !font-normal !shadow-none"
              contentClassName="!rounded-[13px] !shadow-[0_4px_14px_rgba(17,16,15,.08)]"
            />
          </div>
        </div>
      </section>

      <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2 px-0.5">
        <div>
          <h2 className="text-[20px] font-semibold tracking-[-.035em] text-neutral-950">Listado de productos</h2>
          <p className="mt-0.5 text-[11px] text-neutral-500">
            {isLoading ? 'Actualizando datos…' : `${filteredProducts.length.toLocaleString('es-AR')} ${filteredProducts.length === 1 ? 'resultado' : 'resultados'}`}
          </p>
        </div>
        {!isLoading && hasFilters ? (
          <button type="button" onClick={()=>{setSearch('');setCategoryId('all');setStatusFilter('all');setPage(1);}} className="inline-flex items-center gap-1.5 rounded-full bg-central-orange/10 px-3 py-1.5 text-[11px] font-medium text-central-ember focus-visible:outline-central-orange">
            <XCircle size={12} strokeWidth={1.7} /> Limpiar filtros
          </button>
        ) : null}
      </div>

      {productsError || categoriesError || ingredientsError ? (
        <DataLoadError
          message={productsError ?? categoriesError ?? ingredientsError ?? 'No se pudieron cargar los datos.'}
          onRetry={async () => {
            await Promise.all([refresh(), refreshCategories(), refreshIngredients()]);
          }}
        />
      ) : isLoading ? <ProductoTableSkeleton /> : <div className="min-w-0 2xl:overflow-hidden 2xl:rounded-[20px] 2xl:border 2xl:border-neutral-200/75 2xl:bg-white"><ProductoTable
        products={visible} sort={sort} onSort={changeSort}
        categories={categorias}
        ingredients={ingredientes}
        onEdit={openEditProduct}
        onHistory={product=>openHistory(product.id)}
        onDelete={(id) => requestAction({ title: 'Eliminar producto', description: '¿Seguro que querés eliminar este producto? Esta acción quita el producto del catálogo.', confirmLabel: 'Eliminar', tone: 'danger', run: () => mutations.remove(id) })}
        onToggleActive={(id) => requestAction({ title: 'Cambiar estado del producto', description: '¿Seguro que querés activar o desactivar este producto?', confirmLabel: 'Confirmar cambio', run: () => mutations.toggleActive(id) })}
        onToggleAvailable={(id) => requestAction({ title: 'Cambiar disponibilidad', description: '¿Seguro que querés cambiar la disponibilidad de este producto en el menú?', confirmLabel: 'Confirmar cambio', run: () => mutations.toggleAvailable(id) })}
        onToggleFeatured={(id) => requestAction({ title: 'Cambiar destacado', description: '¿Seguro que querés modificar si este producto aparece como recomendado?', confirmLabel: 'Confirmar cambio', run: () => mutations.toggleFeatured(id) })}
      /><TablePagination page={safePage} pageSize={PRODUCT_PAGE_SIZE} totalItems={sorted.length} onPageChange={setPage}/></div>}

      </div>
      <Modal
        open={modalOpen}
        onClose={closeProductForm}
        title={editing ? 'Editar producto' : 'Crear producto'}
        size="xl"
        theme="light"
        panelClassName="product-create-modal !max-w-[1480px] !rounded-[18px] !border-neutral-200/70 !bg-white !shadow-[0_8px_24px_rgba(17,16,15,.12)]"
      >
        {formError ? (
          <div role="alert" className="mb-4 rounded-[12px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] leading-5 text-red-700">
            <strong className="font-semibold">No se pudo guardar.</strong> {formError}
          </div>
        ) : null}
        <ProductoForm
          key={editing?.id ?? 'new'}
          product={editing}
          categories={categorias}
          ingredients={ingredientes}
          isSaving={mutations.isSaving || Boolean(pendingFormValues)}
          onDirtyChange={setDirty} onPreparingChange={setPreparing}
          onCancel={closeProductForm}
          onEditExisting={(productId) => { requestNavigation(()=>{setDirty(false);void editExistingById(productId);}); }}
          onSubmit={(values) => {
            setFormError(null);
            setPendingFormValues({
              values,
              targetId: editing?.id ?? null,
              originalName: editing?.name ?? null,
            });
          }}
        />
      </Modal>
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ''}
        description={pendingAction?.description ?? ''}
        confirmLabel={pendingAction?.confirmLabel}
        tone={pendingAction?.tone}
        theme="light"
        isLoading={mutations.isSaving}
        onCancel={() => setPendingAction(null)}
        onConfirm={confirmAction}
      />
      <ConfirmDialog
        open={Boolean(pendingFormValues)}
        title={pendingFormValues?.targetId ? 'Guardar edición' : 'Crear producto nuevo'}
        description={pendingFormValues?.targetId
          ? `Se actualizará «${pendingFormValues.originalName ?? pendingFormValues.values.name}» sin crear un producto duplicado. ¿Confirmás?`
          : `Se creará «${pendingFormValues?.values.name ?? ''}» como un producto nuevo. ¿Confirmás?`}
        confirmLabel={pendingFormValues?.targetId ? 'Guardar cambios' : 'Crear producto'}
        theme="light"
        isLoading={mutations.isSaving}
        onCancel={() => setPendingFormValues(null)}
        onConfirm={confirmFormSave}
      />
    </div>
  );
}

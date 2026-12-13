'use client';

import { useCallback,useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Edit3,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { adminTabClass,adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { ReportSortableHeader } from '@/features/reportes/components/ReportSortableHeader';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import styles from './counter-sale.module.css';
import { Button } from '@/shared/components/ui/Button';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';
import { useCategoryDiscounts } from '@/features/promociones/hooks/useCategoryDiscounts';
import { useBusinessConfig } from '@/features/configuracion/hooks/useBusinessConfig';
import { businessDate,effectiveProductOffer,normalizeCampaignText } from '@/features/promociones/utils/descuentos.utils';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { getProductos, subscribeToProducts } from '@/features/productos/services/productos.service';
import type { Product } from '@/features/productos/types/producto.types';
import { getCategorias, subscribeToCategories } from '@/features/categorias/services/categorias.service';
import type { Category } from '@/features/categorias/types/categoria.types';
import {
  cancelCounterSale,
  createCounterSale,
  getCounterSaleForEdit,
  getCounterSales,
  updateCounterSale,
  type CounterPaymentMethod,
  type CounterSaleFilters,
  type CounterSortKey,
  type CounterSaleListItem,
  type CounterServiceMode,
  type SalesChannel,
} from '../services/venta-mostrador.service';

type CartLine = {
  product: Product;
  quantity: number;
};

export function VentaMostradorPage() {
  const [dirty,setDirty]=useState(false);
  const onLock=useCallback((locked:boolean)=>setDirty(locked),[]);
  useAdminUnsavedChanges(dirty);
  return <div className="counter-wallet min-w-0"><h1 className="mb-5 text-[28px] font-semibold tracking-tight text-neutral-950 sm:text-[34px]">Venta mostrador</h1><SalesForm channel="counter" onLock={onLock}/></div>;
}

export function SalesForm({channel,onLock}:{channel:SalesChannel;onLock?:(locked:boolean,busy?:boolean)=>void}) {
  const isPedidosYa=channel==='pedidosya';
  const {campaigns,loading:campaignsLoading,error:campaignsError}=useCategoryDiscounts();
  const {config}=useBusinessConfig();
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=window.setInterval(()=>setNow(new Date()),60000);return ()=>window.clearInterval(timer);},[]);
  const today=businessDate(now,config?.timezone);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [query, setQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [serviceMode, setServiceMode] = useState<CounterServiceMode>('takeaway');
  const [paymentMethod, setPaymentMethod] = useState<CounterPaymentMethod>(isPedidosYa?'pedidosya':'efectivo');
  const [transferAmount, setTransferAmount] = useState<number | undefined>();
  const saleRequestKey = useRef<string | null>(null);
  const requestFingerprint=useRef('');
  const operationLock=useRef(false);
  const [confirmSave,setConfirmSave]=useState(false);
  const [discardAction,setDiscardAction]=useState<(()=>void)|null>(null);
  const [catalogError,setCatalogError]=useState<string|null>(null);
  const [categoryError,setCategoryError]=useState<string|null>(null);
  const [categoriesLoading,setCategoriesLoading]=useState(true);
  const [salesError,setSalesError]=useState<string|null>(null);
  const [openingEdit,setOpeningEdit]=useState(false);
  const [saleSearch,setSaleSearch]=useState('');
  const [salesQuery,setSalesQuery]=useState('');
  const [saleStatus,setSaleStatus]=useState<NonNullable<CounterSaleFilters['status']>>('all');
  const [salePayment,setSalePayment]=useState<NonNullable<CounterSaleFilters['payment']>>('all');
  const [saleMode,setSaleMode]=useState<NonNullable<CounterSaleFilters['mode']>>('all');
  const [saleSort,setSaleSort]=useState<{key:CounterSortKey;descending:boolean}>({key:'date',descending:true});
  const salesRequest=useRef(0),productsRequest=useRef(0),categoriesRequest=useRef(0);
  const mixedPaymentsEnabled = process.env.NEXT_PUBLIC_ENABLE_MIXED_PAYMENTS === 'true';
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [lastSale, setLastSale] = useState<{ orderCode: string; total: number } | null>(null);
  const [editingSale, setEditingSale] = useState<{ id: string; orderCode: string; updatedAt:string } | null>(null);
  const [sales, setSales] = useState<CounterSaleListItem[]>([]);
  const [salesPage, setSalesPage] = useState(1);
  const [salesTotal, setSalesTotal] = useState(0);
  const [salesLoading, setSalesLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<CounterSaleListItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const busy=submitting||cancelling||openingEdit;
  const fingerprint=JSON.stringify({cart:cart.map(l=>[l.product.id,l.quantity]),customerName,customerPhone,notes,serviceMode,paymentMethod,transferAmount});
  const emptyFingerprint=JSON.stringify({cart:[],customerName:'',customerPhone:'',notes:'',serviceMode:'takeaway',paymentMethod:isPedidosYa?'pedidosya':'efectivo',transferAmount:undefined});
  const [baseline,setBaseline]=useState(emptyFingerprint);
  const dirty=fingerprint!==baseline;
  useEffect(()=>{onLock?.(busy||dirty||Boolean(cancelTarget)||confirmSave,busy);return ()=>onLock?.(false);},[busy,dirty,cancelTarget,confirmSave,onLock]);
  function guardDraft(action:()=>void){if(operationLock.current)return;if(dirty)setDiscardAction(()=>action);else action();}
  useEffect(()=>{const id=window.setTimeout(()=>setSalesQuery(saleSearch),250);return ()=>window.clearTimeout(id);},[saleSearch]);

  const loadProducts=useCallback(async(background=false)=>{
   const id=++productsRequest.current;
   if(!background)setLoading(true);
   try{const rows=await getProductos({active:'active',available:'available'});if(id===productsRequest.current){setProducts(rows);setCatalogError(null);}}
   catch(e){if(id===productsRequest.current)setCatalogError(e instanceof Error?e.message:'No se pudieron cargar los productos.');}
   finally{if(id===productsRequest.current)setLoading(false);}
  },[]);
  const loadCategories=useCallback(async()=>{
   const id=++categoriesRequest.current;
   try{const rows=await getCategorias({active:'active'});if(id===categoriesRequest.current){setCategories(rows);setCategoryError(null);}}
   catch(e){if(id===categoriesRequest.current)setCategoryError(e instanceof Error?e.message:'No se pudieron cargar las categorías.');}
   finally{if(id===categoriesRequest.current)setCategoriesLoading(false);}
  },[]);
  const loadSales=useCallback(async(targetPage=salesPage,background=false)=>{
   const id=++salesRequest.current;
   if(!background)setSalesLoading(true);
   try{const result=await getCounterSales({page:targetPage,pageSize:10,channel,filters:{search:salesQuery,status:saleStatus,payment:salePayment,mode:saleMode,sort:saleSort.key,descending:saleSort.descending}});
    if(id!==salesRequest.current)return;
    setSales(result.rows);setSalesTotal(result.total);setSalesError(null);
    const max=Math.max(1,Math.ceil(result.total/result.pageSize));
    if(targetPage>max)setSalesPage(max);
   }catch(e){if(id===salesRequest.current)setSalesError(e instanceof Error?e.message:'No se pudieron cargar las ventas.');}
   finally{if(id===salesRequest.current)setSalesLoading(false);}
  },[salesPage,channel,salesQuery,saleStatus,salePayment,saleMode,saleSort.key,saleSort.descending]);
  useEffect(()=>{document.body.classList.add('counter-wallet-active');return ()=>document.body.classList.remove('counter-wallet-active');},[]);
  useEffect(()=>{void loadProducts();void loadCategories();const p=subscribeToProducts(()=>void loadProducts(true)),c=subscribeToCategories(()=>void loadCategories());return ()=>{productsRequest.current++;categoriesRequest.current++;p();c();};},[loadProducts,loadCategories]);
  useEffect(()=>{void loadSales();return ()=>{salesRequest.current++;};},[loadSales]);

  const visibleCategories = useMemo(
    () => categories.filter((category) => products.some((product) => product.categoryId === category.id)),
    [categories, products],
  );

  useEffect(() => {
    if (
      selectedCategoryId !== 'all'
      && !visibleCategories.some((category) => category.id === selectedCategoryId)
    ) {
      setSelectedCategoryId('all');
    }
  }, [selectedCategoryId, visibleCategories]);

  const filteredProducts = useMemo(() => {
    const normalized = normalizeCampaignText(query);

    return products.filter((product) => {
      const matchesCategory = selectedCategoryId === 'all' || product.categoryId === selectedCategoryId;
      if (!matchesCategory) return false;
      if (!normalized) return true;

      return [product.name, product.description].some((value) =>
        normalizeCampaignText(value??'').includes(normalized),
      );
    }).sort((a,b)=>a.name.localeCompare(b.name,'es-AR',{sensitivity:'base',numeric:true})||a.id.localeCompare(b.id));
  }, [products, query, selectedCategoryId]);

  const itemCount = cart.reduce((total, line) => total + line.quantity, 0);
  const mixedCampaignPricing=!isPedidosYa&&!editingSale&&paymentMethod==='combinado';
  const productById=useMemo(()=>new Map(products.map(p=>[p.id,p])),[products]);
  const historicalPrices=useRef(new Map<string,number>());
  const priceFor=(p:Product)=>{
    const historic=editingSale?historicalPrices.current.get(p.id):undefined;
    if(historic!==undefined)return historic;
    const current=productById.get(p.id)??p;
    return mixedCampaignPricing?effectiveProductOffer(campaigns,current.id,current.categoryId,current.currentPrice,today).price:current.currentPrice;
  };
  const total=Math.round(cart.reduce((sum,line)=>sum+Math.round(priceFor(line.product)*100)*line.quantity,0))/100;
  const parsedTransferAmount = transferAmount ?? NaN;
  const validMixedSplit = paymentMethod !== 'combinado' || (
    !editingSale && !campaignsLoading&&!campaignsError && Number.isFinite(parsedTransferAmount) && parsedTransferAmount > 0
    && Math.abs(parsedTransferAmount * 100 - Math.round(parsedTransferAmount * 100)) < 0.000001
    && parsedTransferAmount < total
  );

  const invalidProduct=cart.some(l=>!productById.has(l.product.id)&&!(editingSale&&historicalPrices.current.has(l.product.id)));
  const validDetails=customerName.trim().length<=120&&customerPhone.trim().length<=40&&(!customerPhone.trim()||customerPhone.replace(/\D/g,'').length>=6)&&notes.length<=950;
  const canSave=!busy&&!loading&&!categoriesLoading&&!catalogError&&!categoryError&&!invalidProduct&&cart.length>0&&cart.length<=50&&validDetails&&validMixedSplit&&Number.isFinite(total)&&total>=0&&(!isPedidosYa||total>0)&&total<=9999999999.99&&(!editingSale||dirty);
  function addProduct(product: Product) {
    if(operationLock.current||confirmSave)return;
    if(cart.length>=50&&!cart.some(l=>l.product.id===product.id)){toast.warning('Máximo 50 productos distintos por venta.');return;}
    setLastSale(null);
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) =>
          line.product.id === product.id
            ? { ...line, quantity: Math.min(99, line.quantity + 1) }
            : line,
        );
      }
      return [...current, { product, quantity: 1 }];
    });
  }

  function changeQuantity(productId: string, delta: number) {
    if(operationLock.current||confirmSave)return;
    setCart((current) =>
      current
        .map((line) =>
          line.product.id === productId
            ? { ...line, quantity: Math.max(0, Math.min(99, line.quantity + delta)) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }

  function removeProduct(productId: string) {
    if(operationLock.current||confirmSave)return;
    setCart((current) => current.filter((line) => line.product.id !== productId));
  }

  function clearSale() {
    historicalPrices.current.clear();setBaseline(emptyFingerprint);requestFingerprint.current='';
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
    setServiceMode('takeaway');
    setPaymentMethod(isPedidosYa?'pedidosya':'efectivo');
    setTransferAmount(undefined);
    saleRequestKey.current = null;
    setLastSale(null);
    setEditingSale(null);
  }

  async function startEditingSale(sale: CounterSaleListItem) {
    if(sale.status==='cancelado'||operationLock.current)return;
    operationLock.current=true;setOpeningEdit(true);
    try {
      const detail = await getCounterSaleForEdit(sale.id,channel);
      const editCart: CartLine[] = detail.items.map((item) => {
        if (!item.productId) {
          throw new Error(`La venta ${sale.orderCode} contiene un producto eliminado y no puede editarse de forma segura.`);
        }

        const currentProduct = products.find((product) => product.id === item.productId);
        const product: Product = currentProduct
          ? { ...currentProduct, currentPrice: item.unitPrice }
          : {
              id: item.productId,
              name: item.productName,
              slug: '',
              description: 'Producto de la venta original',
              imageUrl: item.imageUrl ?? '',
              categoryId: item.categoryId ?? '',
              currentPrice: item.unitPrice,
              active: false,
              available: false,
              featured: false,
              isPromotion: item.isPromotion,
              createdAt: item.createdAt,
              updatedAt: item.createdAt,
            };

        return { product, quantity: item.quantity };
      });

      historicalPrices.current=new Map(editCart.map(l=>[l.product.id,l.product.currentPrice]));
      const name=detail.customerName===(isPedidosYa?'PedidosYa':'Venta mostrador')?'':detail.customerName;
      const phone=detail.customerPhone==='Sin teléfono'?'':detail.customerPhone;
      setBaseline(JSON.stringify({cart:editCart.map(l=>[l.product.id,l.quantity]),customerName:name,customerPhone:phone,notes:detail.notes,serviceMode:detail.serviceMode,paymentMethod:detail.paymentMethod,transferAmount:undefined}));
      setCart(editCart);
      setCustomerName(detail.customerName === (isPedidosYa?'PedidosYa':'Venta mostrador') ? '' : detail.customerName);
      setCustomerPhone(detail.customerPhone === 'Sin teléfono' ? '' : detail.customerPhone);
      setServiceMode(detail.serviceMode);
      setPaymentMethod(detail.paymentMethod);
      setTransferAmount(undefined);
      saleRequestKey.current = null;
      setNotes(detail.notes);
      setEditingSale({ id: detail.id, orderCode: detail.orderCode,updatedAt:detail.updatedAt });
      setLastSale(null);
      window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo abrir la venta para editar.');
    }finally{operationLock.current=false;setOpeningEdit(false);}
  }

  async function confirmCancelSale() {
    if(!cancelTarget||operationLock.current)return;
    operationLock.current=true;setCancelling(true);
    try {
      await cancelCounterSale(cancelTarget.id,channel,cancelTarget.updatedAt);
      toast.success(`Venta ${cancelTarget.orderCode} cancelada.`);
      setCancelTarget(null);

      if (sales.length === 1 && salesPage > 1) {
        setSalesPage((current) => current - 1);
      } else {
        await loadSales(salesPage, true);
      }

      if (editingSale?.id === cancelTarget.id) clearSale();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cancelar la venta.');
    } finally {
      operationLock.current=false;setCancelling(false);
    }
  }

  async function registerSale() {
    if(operationLock.current)return;
    if(!canSave){setConfirmSave(false);toast.warning('Revisá los datos y el total antes de confirmar la venta.');return;}
    operationLock.current=true;setSubmitting(true);
    try {
      const draft={customerName,customerPhone,serviceMode,paymentMethod,notes,items:cart.map(l=>({productId:l.product.id,quantity:l.quantity})),expectedUpdatedAt:editingSale?.updatedAt,expectedTotal:total,...(paymentMethod==='combinado'?{transferAmount:parsedTransferAmount}:{})};
      const key=JSON.stringify({id:editingSale?.id,...draft});
      if(requestFingerprint.current!==key||!saleRequestKey.current){saleRequestKey.current=crypto.randomUUID();requestFingerprint.current=key;}
      const payload={...draft,requestKey:saleRequestKey.current};
      const result = editingSale
        ? await updateCounterSale(editingSale.id, payload)
        : await createCounterSale(payload);

      const wasEditing = Boolean(editingSale);
      setConfirmSave(false);clearSale();
      setLastSale({ orderCode: result.orderCode, total: result.total });

      if (wasEditing) {
        await loadSales(salesPage, true);
        toast.success(`Venta ${result.orderCode} actualizada correctamente.`);
      } else {
        if (salesPage !== 1) setSalesPage(1);
        else await loadSales(1, true);
        toast.success(`Venta ${result.orderCode} registrada correctamente.`);
      }
    } catch (error) {
      setConfirmSave(false);toast.error(error instanceof Error ? error.message : 'No se pudo registrar la venta.');
      if(!isPedidosYa)void loadProducts(true);
    } finally {
      operationLock.current=false;setSubmitting(false);
    }
  }

  const filteredSales=Boolean(saleSearch.trim())||saleStatus!=='all'||salePayment!=='all'||saleMode!=='all';
  const salesWaiting=salesLoading||saleSearch!==salesQuery;
  function sortSales(key:string){setSaleSort(s=>({key:key as CounterSortKey,descending:s.key===key?!s.descending:['date','total','units'].includes(key)}));setSalesPage(1);}
  const groupClass=adminTabListClass+' gap-0';
  const tabClass=(active:boolean)=>adminTabClass(active)+' inline-flex flex-1 items-center justify-center gap-1.5 !px-2 !py-2.5 !text-[12px] whitespace-nowrap';
  return (
    <div className="counter-wallet min-w-0 pb-8" style={{'--sales-accent':isPedidosYa?'#EA044E':'#D88918'} as React.CSSProperties}>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[18px] font-semibold text-neutral-950">{isPedidosYa?'PedidosYa':'Punto de venta'}</h2>
        </div>
        <div className="flex items-center gap-2 self-start rounded-full border border-neutral-200/70 bg-white px-3 py-1.5 text-[11px] font-medium text-neutral-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {editingSale ? 'Editando venta' : isPedidosYa?'Venta de plataforma':'Venta presencial'}
        </div>
      </div>

      {lastSale ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[13px] border border-emerald-200/70 bg-emerald-50 px-4 py-3 text-emerald-800">
          <div className="flex items-center gap-3">
            <CheckCircle2 size={20} className="shrink-0" />
            <div>
              <p className="text-sm font-semibold">Venta guardada · {lastSale.orderCode}</p>
              <p className="mt-0.5 text-xs text-emerald-700">Total {formatCurrency(lastSale.total)}</p>
            </div>
          </div>
          <button type="button" onClick={() => setLastSale(null)} className="text-xs font-medium underline underline-offset-2">Ocultar</button>
        </div>
      ) : null}

      {editingSale ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[13px] border border-[color:var(--sales-accent)]/20 bg-[color:var(--sales-accent)]/10 px-4 py-3 text-neutral-900">
          <div className="flex items-center gap-3">
            <Edit3 size={19} className="shrink-0 text-[color:var(--sales-accent)]" />
            <div>
              <p className="text-sm font-semibold">Editando venta · {editingSale.orderCode}</p>
              <p className="mt-0.5 text-xs text-neutral-600">Podés corregir productos, cantidades, cliente, modalidad, pago y observaciones.</p>
            </div>
          </div>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={()=>guardDraft(clearSale)}>Cancelar edición</Button>
        </div>
      ) : null}

      <section className="min-w-0">
        <fieldset disabled={busy||confirmSave} className="min-w-0">
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_390px]">
          <div className="min-w-0 rounded-[20px] border border-neutral-200/70 bg-white p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-central-carbon">Productos</h2>
                
              </div>
              <div className="flex h-9 w-full max-w-md items-center gap-2 rounded-[11px] border border-neutral-200/80 bg-[#f7f7f9] px-3 transition-colors duration-200 motion-reduce:transition-none focus-within:border-[color:var(--sales-accent)]/40 focus-within:bg-white focus-within:ring-2 focus-within:ring-[color:var(--sales-accent)]/10 sm:w-72">
                <Search size={16} className="text-neutral-400" />
                <input
                  aria-label="Buscar producto" value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar producto…"
                  className="min-w-0 flex-1 bg-transparent text-[12px] outline-none placeholder:text-neutral-400"
                />
              </div>
            </div>

            <div className="mb-4 overflow-x-auto"><div role="group" aria-label="Filtrar por categoría" className={adminTabListClass+' min-w-max !flex-nowrap gap-0'}>{[{id:'all',name:'Todos'},...visibleCategories].map(c=><button key={c.id} type="button" aria-pressed={selectedCategoryId===c.id} onClick={()=>setSelectedCategoryId(c.id)} className={adminTabClass(selectedCategoryId===c.id)+' whitespace-nowrap !px-3 !py-2'}>{c.name}</button>)}</div></div>
            {(catalogError||categoryError)&&<div role="alert" className="mb-3 flex flex-wrap items-center gap-2 text-xs text-red-700">{catalogError||categoryError}<button type="button" className="underline" onClick={()=>{void loadProducts();void loadCategories();}}>Reintentar</button></div>}
            {loading||categoriesLoading ? (
              <div className="grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
                {Array.from({ length: 9 }).map((_, index) => (
                  <div key={index} className="h-[144px] animate-pulse motion-reduce:animate-none rounded-[14px] border border-neutral-200 bg-neutral-50 p-4"><div className="flex justify-between gap-2"><div className="w-2/3 space-y-2"><div className="h-4 rounded bg-neutral-200"/><div className="h-3 rounded bg-neutral-100"/></div><div className="h-8 w-8 rounded bg-neutral-100"/></div><div className="mt-6 h-5 w-1/3 rounded bg-neutral-100"/></div>
                ))}
              </div>
            ) : filteredProducts.length ? (
              <div className="grid min-w-0 gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
                {filteredProducts.map((product) => {
                  const quantity = cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
                  const isSelected = quantity > 0;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => addProduct(product)}
                      disabled={busy||confirmSave||quantity>=99}
                      aria-label={`Agregar ${product.name}, ${quantity} en venta`}
                      aria-pressed={isSelected}
                      className={`group min-h-[144px] min-w-0 cursor-pointer rounded-[14px] border p-4 text-left focus-visible:outline-2 focus-visible:outline-central-orange transition-colors duration-200 motion-reduce:transition-none active:scale-[.99] ${isPedidosYa?'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA044E]':''} ${
                        isSelected
                          ? 'border-[color:var(--sales-accent)]/40 bg-[color:var(--sales-accent)]/5 hover:border-[color:var(--sales-accent)]/70 hover:bg-[color:var(--sales-accent)]/10'
                          : 'border-neutral-200/70 bg-[#fafafa] hover:border-neutral-300 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-central-carbon">{product.name}</p>
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-neutral-500">{product.description || 'Sin descripción'}</p>
                        </div>
                        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-sm transition ${
                          isSelected
                            ? 'bg-[color:var(--sales-accent)] text-white group-hover:brightness-95'
                            : 'bg-[color:var(--sales-accent)]/10 text-[color:var(--sales-accent)] group-hover:bg-[color:var(--sales-accent)] group-hover:text-white'
                        }`}>
                          <Plus size={16} />
                        </span>
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-2">
                        <p className="text-lg font-semibold text-central-carbon">{formatCurrency(priceFor(product))}</p>
                        {(
                          <span aria-hidden={!quantity} className={`${quantity?'opacity-100':'opacity-0'} transition-opacity duration-200 motion-reduce:transition-none rounded-sm border border-[color:var(--sales-accent)]/20 bg-white/80 px-2 py-1 text-[10px] font-semibold text-[color:var(--sales-accent)]`}>{quantity} en venta</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-sm border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-500">No hay productos que coincidan con los filtros.</div>
            )}
          </div>

          <aside className="min-w-0 self-start rounded-[20px] border border-neutral-200/70 bg-white p-4 sm:p-5 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
            <div className={'relative overflow-hidden rounded-[18px] px-5 py-5 text-white '+(isPedidosYa?'bg-[#EA044E]':'bg-[#191b20]')}>
              <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-[color:var(--sales-accent)]/10 blur-[42px]" aria-hidden="true" />
              <div className="relative flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium uppercase tracking-[.12em] text-white/50">{editingSale ? 'Actualizar venta' : isPedidosYa?'PedidosYa':'Cobro en mostrador'}</p>
                <span className="grid h-8 w-8 place-items-center rounded-[10px] border border-white/10 bg-white/[.07] text-white/75"><ShoppingBag size={16} /></span>
              </div>
              <p className="relative mt-1 text-[12px] text-white/55">{isPedidosYa?'Total de venta':'Total a cobrar'}</p>
              <p className="relative mt-3 break-words text-[clamp(2.35rem,3.5vw,3.1rem)] font-semibold leading-none tracking-[-.055em] [font-variant-numeric:tabular-nums]">{formatCurrency(total)}</p>
              <div className="relative mt-5 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                <span className="text-[11px] text-white/55">{itemCount} {itemCount === 1 ? 'unidad' : 'unidades'} en esta venta</span>
                {<button type="button" disabled={!cart.length} onClick={()=>guardDraft(()=>{setCart([]);setLastSale(null);})} className="cursor-pointer text-[11px] font-medium text-white/65 transition-colors hover:text-white disabled:opacity-40">Vaciar venta</button>}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold tracking-tight text-neutral-900">{isPedidosYa?'Datos del pedido':'Datos del cobro'}</h2>
                
              </div>
            </div>

            {!isPedidosYa&&<div role="group" aria-label="Modalidad de venta" className={'mt-4 '+groupClass}>{([{value:'takeaway',label:'Para llevar',Icon:ShoppingBag},{value:'dine_in',label:'Comer ahí',Icon:UtensilsCrossed}] as const).map(({value,label,Icon})=><button key={value} type="button" aria-pressed={serviceMode===value} onClick={()=>setServiceMode(value)} className={tabClass(serviceMode===value)}><Icon size={15}/>{label}</button>)}</div>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <label className="min-w-0">
                <span className="mb-1.5 block text-xs font-medium text-neutral-500">Cliente <span className="font-normal">(opcional)</span></span>
                <Input maxLength={120} value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Ej. Juan" className="!h-9 !w-full !rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-neutral-900 placeholder:!text-neutral-400 !shadow-none px-3 !text-[12px] font-normal outline-none transition-colors duration-200 motion-reduce:transition-none focus:border-[color:var(--sales-accent)]/40 focus:!bg-white focus:ring-2 focus:ring-[color:var(--sales-accent)]/10" />
              </label>
              {!isPedidosYa?<label className="min-w-0">
                <span className="mb-1.5 block text-xs font-medium text-neutral-500">Teléfono <span className="font-normal">(opcional)</span></span>
                <Input maxLength={40} value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="Ej. 3794…" inputMode="tel" className="!h-9 !w-full !rounded-[11px] !border-neutral-200/70 !bg-[#f7f7f9] !text-neutral-900 placeholder:!text-neutral-400 !shadow-none px-3 !text-[12px] font-normal outline-none transition-colors duration-200 motion-reduce:transition-none focus:border-[color:var(--sales-accent)]/40 focus:!bg-white focus:ring-2 focus:ring-[color:var(--sales-accent)]/10" />
              </label>:null}
            </div>

            {!isPedidosYa?<div className="mt-4">
              <p className="mb-1.5 text-xs font-medium text-neutral-500">Medio de pago</p>
              <div role="group" aria-label="Medio de pago" className={groupClass}>
                {([{value:'efectivo',label:'Efectivo',Icon:Banknote},{value:'transferencia',label:'Transferencia',Icon:CreditCard},...(mixedPaymentsEnabled&&!editingSale?[{value:'combinado' as const,label:'Mixto',Icon:CreditCard}]:[])] as const).map(({value,label,Icon})=><button key={value} type="button" aria-pressed={paymentMethod===value} onClick={()=>{setPaymentMethod(value);if(value!=='combinado')setTransferAmount(undefined);}} className={tabClass(paymentMethod===value)}><Icon size={14}/>{label}</button>)}
              </div>
              <div className={styles.mixedFields} data-open={paymentMethod==='combinado'} inert={paymentMethod!=='combinado'} aria-hidden={paymentMethod!=='combinado'}><div className={styles.mixedInner}><div className="pt-3 space-y-2">
                  <label htmlFor="mixed-counter-transfer" className="block text-xs font-medium text-neutral-600">Transferencia recibida y verificada</label>
                  <NumericInput id="mixed-counter-transfer" kind="money" liveMoneyFormat disabled={paymentMethod!=='combinado'||busy||confirmSave} min={0} max={9999999999.99} value={transferAmount}
                    onValueChange={value => { setTransferAmount(value); }} placeholder="Ej.: $10.000,00"
                    className="!h-10 !w-full !rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] !text-neutral-900 !shadow-none focus:!bg-white"/>
                  <div className="flex justify-between text-xs text-neutral-600"><span>Efectivo recibido</span><strong>{Number.isFinite(parsedTransferAmount) ? formatCurrency(Math.max(0,total-parsedTransferAmount)) : '—'}</strong></div>
                  {mixedCampaignPricing&&(campaignsLoading||campaignsError)?<p role="status" className="text-xs text-amber-800">{campaignsError?'No se pudieron verificar las campañas. Actualizá la pantalla antes de cobrar.':'Consultando ofertas vigentes…'}</p>:null}
                  <div className="min-h-8 text-[11px] leading-4"><p className={'text-red-600 transition-opacity duration-200 motion-reduce:transition-none '+(!validMixedSplit&&!campaignsLoading&&!campaignsError?'opacity-100':'opacity-0')} aria-hidden={validMixedSplit||campaignsLoading||!!campaignsError}>La transferencia debe ser mayor a cero y menor que el total.</p></div>
                  <p className="text-[11px] text-neutral-500">Confirmá los dos importes solo cuando hayas recibido el dinero.</p>
                </div></div></div>
            </div>:<p className="mt-3 text-xs text-neutral-500">Registro de venta de la plataforma, sin cobro en caja.</p>}

            <div className="mt-5 border-t border-neutral-100 pt-4">
              {cart.length ? (
                <div className="space-y-3">
                  {cart.map((line) => (
                    <div key={line.product.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 min-[420px]:grid-cols-[minmax(0,1fr)_auto_auto_auto] xl:grid-cols-[minmax(0,1fr)_auto] 2xl:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-central-carbon">{line.product.name}</p>
                        <p className="mt-0.5 text-xs text-neutral-500">{formatCurrency(priceFor(line.product))} c/u</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 rounded-[10px] bg-[#f1f1f3] p-1">
                        <button type="button" onClick={() => changeQuantity(line.product.id, -1)} className={`grid h-7 w-7 place-items-center rounded-sm transition-colors duration-200 motion-reduce:transition-none ${isPedidosYa?'text-[#EA044E] hover:bg-[#FFF0F5] hover:text-[#D90445] focus-visible:outline-2 focus-visible:outline-[#EA044E]':'text-neutral-500 hover:bg-white hover:text-central-carbon'}`} aria-label={`Quitar una unidad de ${line.product.name}`}><Minus size={13} /></button>
                        <span className="w-7 text-center text-xs font-semibold">{line.quantity}</span>
                        <button type="button" onClick={() => changeQuantity(line.product.id, 1)} disabled={line.quantity>=99} className={`grid h-7 w-7 place-items-center rounded-sm transition-colors duration-200 motion-reduce:transition-none ${isPedidosYa?'text-[#EA044E] hover:bg-[#FFF0F5] hover:text-[#D90445] focus-visible:outline-2 focus-visible:outline-[#EA044E]':'text-neutral-500 hover:bg-white hover:text-central-carbon'}`} aria-label={`Agregar una unidad de ${line.product.name}`}><Plus size={13} /></button>
                      </div>
                      <p className="min-w-0 text-left tabular-nums text-sm font-semibold text-central-carbon min-[420px]:text-right xl:text-left 2xl:text-right">{formatCurrency(priceFor(line.product) * line.quantity)}</p>
                      <button type="button" onClick={() => removeProduct(line.product.id)} className="justify-self-end grid h-8 w-8 shrink-0 place-items-center rounded-sm text-red-500 hover:bg-red-50" aria-label={`Eliminar ${line.product.name}`}><Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-7 text-center">
                  <Store className="mx-auto text-neutral-300" size={30} />
                  <p className="mt-3 text-sm font-medium text-neutral-500">Todavía no agregaste productos</p>
                  <p className="mt-1 text-xs text-neutral-400">Seleccioná productos desde el listado.</p>
                </div>
              )}
            </div>

            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-medium text-neutral-500">Observaciones <span className="font-normal">(opcional)</span></span>
              <textarea maxLength={950} value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} placeholder="Ej. sin cebolla, mesa del patio…" className="w-full resize-none rounded-[11px] border border-neutral-200/70 bg-[#f7f7f9] px-3 py-2.5 text-[12px] font-normal outline-none transition-colors duration-200 motion-reduce:transition-none focus:border-[color:var(--sales-accent)]/40 focus:!bg-white focus:ring-2 focus:ring-[color:var(--sales-accent)]/10" />
            </label>

            {invalidProduct&&<p role="alert" className="mt-2 text-xs text-red-700">Quitá los productos que ya no están disponibles.</p>}
            {!validDetails&&<p role="alert" className="mt-2 text-xs text-red-700">Revisá el teléfono, nombre y observaciones.</p>}
            <Button
              type="button"
              onClick={()=>setConfirmSave(true)}
              disabled={!canSave||confirmSave}
              className="mt-5 !shadow-none flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-central-orange px-4 text-[13px] font-semibold text-white transition duration-200 motion-reduce:transition-none hover:bg-central-ember active:scale-[.99] disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-400"
            >
              {editingSale ? <Edit3 size={17} /> : <Store size={17} />}
              {submitting
                ? (editingSale ? 'Guardando cambios…' : 'Registrando venta…')
                : (editingSale ? 'Guardar cambios' : isPedidosYa?'Registrar venta PedidosYa':'Registrar venta mostrador')}
            </Button>

            <p className="mt-2 text-center text-[11px] leading-4 text-neutral-400">{editingSale ? 'Los cambios se reflejan automáticamente en Pedidos, Dashboard y Reportes.' : 'La venta se guarda como realizada y se suma automáticamente a Pedidos, Dashboard y Reportes.'}</p>
          </aside>
        </div>
        </fieldset>
      </section>

      <section className="mt-6 overflow-hidden rounded-[20px] border border-neutral-200/70 bg-white">
        <div className="flex flex-col gap-3 border-b border-neutral-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <h2 className="font-semibold text-central-carbon">{isPedidosYa?'Ventas de PedidosYa registradas':'Ventas de mostrador registradas'}</h2>
          <Button type="button" variant="secondary" size="sm" onClick={() => void loadSales(salesPage)} disabled={salesLoading}>
            <RefreshCw size={15} className={salesLoading ? 'animate-spin' : ''} /> Actualizar
          </Button>
        </div>

        {!isPedidosYa&&<div className="flex flex-wrap items-end gap-3 border-b border-neutral-100 p-4"><label className="min-w-0 flex-1 text-[11px] font-medium text-neutral-500">Buscar venta<Input value={saleSearch} maxLength={200} onChange={e=>{setSaleSearch(e.target.value);setSalesPage(1);}} placeholder="Código, cliente o teléfono" className="!mt-1 !h-10 !rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] !text-neutral-900 placeholder:!text-neutral-400 !shadow-none focus:!bg-white"/></label>{([{label:"Estado",value:saleStatus,change:(v:string)=>setSaleStatus(v as typeof saleStatus),options:[{value:"all",label:"Todos"},{value:"entregado",label:"Realizadas"},{value:"cancelado",label:"Canceladas"}]},{label:"Pago",value:salePayment,change:(v:string)=>setSalePayment(v as typeof salePayment),options:[{value:"all",label:"Todos"},{value:"efectivo",label:"Efectivo"},{value:"transferencia",label:"Transferencia"},{value:"combinado",label:"Mixto"}]},{label:"Modalidad",value:saleMode,change:(v:string)=>setSaleMode(v as typeof saleMode),options:[{value:"all",label:"Todas"},{value:"takeaway",label:"Para llevar"},{value:"dine_in",label:"Comer ahí"}]}]).map(f=><div key={f.label} className="w-36"><p className="mb-1 text-[11px] font-medium text-neutral-500">{f.label}</p><Select aria-label={f.label} variant="light" options={f.options} value={f.value} onValueChange={v=>{f.change(v);setSalesPage(1);}} className="!h-10 !shadow-none"/></div>)}{filteredSales&&<button type="button" className="pb-2 text-xs font-medium text-central-ember hover:underline" onClick={()=>{setSaleSearch('');setSalesQuery('');setSaleStatus('all');setSalePayment('all');setSaleMode('all');setSalesPage(1);}}>Limpiar filtros</button>}</div>}
        <div className="max-w-full overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-[12px]">
            <thead className="border-b border-neutral-100 bg-[#f8f8f9] text-[11px] font-medium text-neutral-500">
              <tr>
                {isPedidosYa?<th className="px-5 py-3.5">Fecha</th>:<ReportSortableHeader label="Fecha" column="date" sort={saleSort} onSort={sortSales} align="left"/>}
                {isPedidosYa?<th className="px-4 py-3.5">Venta / Cliente</th>:<ReportSortableHeader label="Venta / Cliente" column="customer" sort={saleSort} onSort={sortSales} align="left"/>}
                {isPedidosYa?<th className="px-4 py-3.5">Modalidad y pago</th>:<ReportSortableHeader label="Modalidad y pago" column="payment" sort={saleSort} onSort={sortSales} align="left"/>}
                {isPedidosYa?<th className="px-4 py-3.5 text-right">Unidades</th>:<ReportSortableHeader label="Unidades" column="units" sort={saleSort} onSort={sortSales} align="right"/>}
                {isPedidosYa?<th className="px-4 py-3.5 text-right">Total</th>:<ReportSortableHeader label="Total" column="total" sort={saleSort} onSort={sortSales} align="right"/>}
                {isPedidosYa?<th className="px-4 py-3.5">Estado</th>:<ReportSortableHeader label="Estado" column="status" sort={saleSort} onSort={sortSales} align="left"/>}
                <th className="px-5 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {salesError&&!salesWaiting?<tr><td colSpan={7} className="px-4 py-8 text-center text-red-700">{salesError} <button type="button" className="underline" onClick={()=>void loadSales()}>Reintentar</button></td></tr>:salesWaiting ? (
                Array.from({length:10},(_,index)=><tr key={index} className="h-[68px] animate-pulse motion-reduce:animate-none">{Array.from({length:7},(_,j)=><td key={j} className="px-4 py-3"><div className="h-4 rounded bg-neutral-100"/><div className="mt-2 h-3 w-2/3 rounded bg-neutral-100"/></td>)}</tr>)
              ) : sales.length ? (
                sales.map((sale) => {
                  const cancelled = sale.status === 'cancelado';
                  return (
                    <tr key={sale.id} className={cancelled ? 'bg-red-50/30 transition-colors duration-200 motion-reduce:transition-none' : sale.paymentMethod==='combinado'?'bg-[#fffbf4] hover:bg-[#fff6e7] transition-colors duration-200 motion-reduce:transition-none':'transition-colors duration-200 motion-reduce:transition-none hover:bg-[#fafafa]'}>
                      <td className="whitespace-nowrap px-5 py-4 text-neutral-500">{formatDateTime(sale.createdAt)}</td>
                      <td className="px-4 py-4">
                        <p className="font-semibold text-neutral-900">{sale.orderCode}</p>
                        <p className="mt-0.5 max-w-[210px] truncate text-[11px] text-neutral-500" title={sale.customerName}>{sale.customerName}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-neutral-800">{isPedidosYa?'PedidosYa':sale.serviceMode === 'dine_in' ? 'Comer ahí' : 'Para llevar'}</p>
                        <p className="mt-0.5 text-[11px] text-neutral-400">{sale.paymentMethod === 'pedidosya'?'Plataforma':sale.paymentMethod === 'combinado' ? 'Pago mixto' : sale.paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'}</p>
                      </td>
                      <td className="px-4 py-4 text-right font-medium text-neutral-600">{sale.itemCount}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-right font-semibold text-neutral-900 [font-variant-numeric:tabular-nums]">{formatCurrency(sale.total)}</td>
                      <td className="px-4 py-4">
                        <span className={cancelled
                          ? 'inline-flex rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700'
                          : 'inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700'}>
                          {cancelled ? 'Cancelada' : 'Realizada'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1.5">
                          <button type="button" onClick={()=>guardDraft(()=>void startEditingSale(sale))} disabled={cancelled||busy||confirmSave||sale.paymentMethod==='combinado'}
                            className="grid h-8 w-8 cursor-pointer place-items-center rounded-[9px] border border-neutral-200 bg-white text-neutral-500 transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-50 hover:text-neutral-900 disabled:cursor-not-allowed disabled:opacity-35"
                            title={sale.paymentMethod==='combinado'?'Las ventas mixtas con cobros registrados no se pueden editar':'Editar venta'} aria-label={`Editar ${sale.orderCode}`}>
                            <Edit3 size={14} />
                          </button>
                          <button type="button" onClick={() => setCancelTarget(sale)} disabled={cancelled||busy||confirmSave}
                            className="grid h-8 w-8 cursor-pointer place-items-center rounded-[9px] border border-red-200 bg-white text-red-500 transition-colors duration-200 motion-reduce:transition-none hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-35"
                            title="Cancelar venta" aria-label={`Cancelar ${sale.orderCode}`}>
                            <XCircle size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-[12px] text-neutral-500">{filteredSales?'No encontramos ventas con estos filtros.':'Todavía no hay ventas registradas para este canal.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={salesPage}
          pageSize={10}
          totalItems={salesTotal}
          onPageChange={setSalesPage}
        />
      </section>

      <ConfirmDialog open={confirmSave} theme="light" title={editingSale?'Guardar cambios':'Confirmar venta'} description={`Total: ${formatCurrency(total)}. ${paymentMethod==='combinado'?'Confirmá solo si recibiste ambos importes.':isPedidosYa?'Se registrará como venta de plataforma.':'Se registrará como venta realizada.'}`} confirmLabel={editingSale?'Guardar cambios':'Registrar venta'} isLoading={submitting} onConfirm={()=>void registerSale()} onCancel={()=>{if(!operationLock.current)setConfirmSave(false);}}/>
      <ConfirmDialog open={!!discardAction} theme="light" title="Cambios sin guardar" description="Se perderán los cambios de la venta actual." tone="danger" confirmLabel="Salir sin guardar" cancelLabel="Seguir editando" onCancel={()=>setDiscardAction(null)} onConfirm={()=>{const action=discardAction;setDiscardAction(null);action?.();}}/>
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={isPedidosYa?"Cancelar venta de PedidosYa":"Cancelar venta de mostrador"}
        description={cancelTarget ? `¿Seguro que querés cancelar ${cancelTarget.orderCode}? La venta quedará en el historial como cancelada. Si tiene cobros registrados, primero se debe registrar el reintegro.` : ''}
        confirmLabel="Cancelar venta"
        tone="danger"
        isLoading={cancelling}
        onConfirm={() => void confirmCancelSale()}
        onCancel={()=>{if(!operationLock.current)setCancelTarget(null);}}
      />
    </div>
  );
}

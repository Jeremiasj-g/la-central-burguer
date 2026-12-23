'use client';
import { useEffect,useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { getProductos } from '@/features/productos/services/productos.service';
import type { Product } from '@/features/productos/types/producto.types';
import { getProductMappings,saveProductMapping } from '../services/pedidosya.service';
import type { ProductMapping } from '../types/pedidosya.types';
export function PedidosYaMappings(){
 const [rows,setRows]=useState<ProductMapping[]>([]),[products,setProducts]=useState<Product[]>([]),[store,setStore]=useState(''),[name,setName]=useState(''),[product,setProduct]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;void Promise.all([getProductMappings(),getProductos({active:'active',available:'available'})]).then(([r,p])=>{if(active){setRows(r);setProducts(p);}}).catch(e=>{if(active)setError(e instanceof Error?e.message:'No se pudieron cargar las equivalencias.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 async function save(){if(busy||!store.trim()||!name.trim()||!product)return;setBusy(true);setError('');try{await saveProductMapping({store:store.trim(),external_name:name.trim(),product_id:product});setRows(await getProductMappings());setName('');setProduct('');}catch(e){setError(e instanceof Error?e.message:'No se pudo guardar la equivalencia.');}finally{setBusy(false);}}
 const input='mt-1 block h-10 w-full rounded-sm border border-neutral-300 px-3 text-sm';
 return <section className="rounded-xl border border-neutral-200 bg-white p-5">
 <h2 className="font-semibold">Equivalencias de productos</h2><p className="mt-1 text-xs text-neutral-500">Relacioná el nombre exacto de un producto de PedidosYa con el catálogo. No cambia ventas ni costos históricos. La descripción completa de los artículos se conserva sin inferir cantidades.</p>
 <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={e=>{e.preventDefault();void save();}}>
 <label className="text-xs text-neutral-600">Tienda<input className={input} value={store} onChange={e=>setStore(e.target.value)} required maxLength={200} disabled={busy||loading}/></label>
 <label className="text-xs text-neutral-600">Nombre en PedidosYa<input className={input} value={name} onChange={e=>setName(e.target.value)} required maxLength={500} disabled={busy||loading}/></label>
 <div className="grid gap-1 text-xs text-neutral-600">Producto del catálogo<Select aria-label="Producto del catálogo" variant="light" disabled={busy||loading} value={product||undefined} onValueChange={setProduct} options={products.map(p=>({label:p.name,value:p.id}))}/></div>
 <div className="self-end"><Button type="submit" disabled={busy||loading||!store.trim()||!name.trim()||!product}>{busy?'Guardando…':'Guardar equivalencia'}</Button></div>
 </form>
 {error&&<p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
 {loading?<div className="mt-3 h-12 animate-pulse rounded-sm bg-neutral-100"/>:rows.length?<div className="mt-3 divide-y divide-neutral-100">{rows.map(r=><div key={r.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>{r.store} · {r.external_name}</span><span className="font-medium">{products.find(p=>p.id===r.product_id)?.name??'Producto no disponible'}</span></div>)}</div>:<p className="mt-3 text-sm text-neutral-500">Todavía no hay equivalencias.</p>}
 </section>;
}

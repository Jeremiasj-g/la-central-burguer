'use client';

import { History, RefreshCw } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { SearchableSelect } from '@/shared/components/ui/SearchableSelect';
import { DatePickerField } from '@/shared/components/ui/DatePickerField';
import { formatCurrency } from '@/shared/utils/format.utils';
import type { Product } from '../types/producto.types';
import { useProductPriceHistory } from '../hooks/useProductPriceHistory';

const dateFormat=new Intl.DateTimeFormat('es-AR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Argentina/Cordoba'});
const percentFormat=new Intl.NumberFormat('es-AR',{maximumFractionDigits:1,signDisplay:'always'});

export function ProductPriceHistory({products,initialProductId}:{products:Product[];initialProductId:string}){
  const history=useProductPriceHistory(initialProductId);
  const {filters,events,loading,error}=history;
  const invalid=!!filters.from&&!!filters.to&&filters.from>filters.to;
  return <section className="min-w-0 space-y-4" aria-label="Historial de precios de productos">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-[20px] font-semibold tracking-[-.035em] text-neutral-950">Historial de precios</h2><p className="mt-1 text-[12px] text-neutral-500">Precios de catálogo registrados en la auditoría. No incluyen descuentos aplicados a una venta.</p></div>
      <Button variant="secondary" size="sm" disabled={loading||invalid} onClick={history.retry}><RefreshCw size={15}/> Actualizar</Button>
    </div>
    <div className="grid min-w-0 gap-3 rounded-[16px] border border-neutral-200 bg-white p-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0"><span className="mb-1.5 block text-[11px] font-medium text-neutral-600">Producto</span><SearchableSelect aria-label="Filtrar historial por producto" value={filters.productId} options={[{value:'all',label:'Todos los productos'},...products.map(p=>({value:p.id,label:p.name}))]} onValueChange={value=>history.change({productId:value})} /></div>
      <div className="min-w-0"><span className="mb-1.5 block text-[11px] font-medium text-neutral-600">Desde</span><DatePickerField ariaLabel="Desde" value={filters.from} maxDate={filters.to||undefined} onChange={value=>history.change({from:value})}/></div>
      <div className="min-w-0"><span className="mb-1.5 block text-[11px] font-medium text-neutral-600">Hasta</span><DatePickerField ariaLabel="Hasta" value={filters.to} minDate={filters.from||undefined} onChange={value=>history.change({to:value})}/></div>
      {(filters.productId!=='all'||filters.from||filters.to)&&<button type="button" className="justify-self-start text-[12px] font-medium text-central-ember underline-offset-4 hover:underline" onClick={()=>history.change({productId:'all',from:'',to:''})}>Limpiar filtros</button>}
    </div>
    {invalid?<p role="alert" className="text-sm text-red-700">La fecha desde no puede ser posterior a la fecha hasta.</p>
      :loading?<div aria-busy="true" aria-label="Cargando precios" className="space-y-2">{Array.from({length:6},(_,i)=><div key={i} className="h-14 animate-pulse rounded-[10px] bg-neutral-100 motion-reduce:animate-none"/>)}</div>
      :error?<div role="alert" className="space-y-3 rounded-[14px] border border-red-100 bg-red-50 p-4 text-sm text-red-700"><p>{error}</p><Button variant="secondary" onClick={history.retry}>Reintentar</Button></div>
      :events.length===0?<div className="py-10 text-center text-neutral-500"><History size={24} className="mx-auto mb-3"/><p className="text-sm">No hay movimientos de precios para estos filtros.</p></div>
      :<div className="overflow-hidden rounded-[16px] border border-neutral-200 bg-white">
        <div className="hidden sm:block"><table className="w-full table-fixed text-left text-[12px]"><thead className="bg-neutral-50 text-[11px] text-neutral-500"><tr><th scope="col" className="w-[29%] px-3 py-3 font-medium">Producto / usuario</th><th scope="col" className="w-[20%] px-3 py-3 font-medium">Fecha</th><th scope="col" className="w-[17%] px-3 py-3 text-right font-medium">Anterior</th><th scope="col" className="w-[17%] px-3 py-3 text-right font-medium">Nuevo</th><th scope="col" className="px-3 py-3 text-right font-medium">Variación</th></tr></thead>
        <tbody className="divide-y divide-neutral-100">{events.map(event=><tr key={event.id} className="hover:bg-neutral-50"><td className="break-words px-3 py-3 font-medium text-neutral-900">{event.productName}<span className="mt-1 block text-[11px] font-normal text-neutral-500">{event.actorName??'Sistema / sin usuario registrado'}</span></td><td className="break-words px-3 py-3 text-neutral-600">{dateFormat.format(new Date(event.recordedAt))}</td><td className="break-words px-3 py-3 text-right tabular-nums text-neutral-500">{event.previousPrice===null?'—':formatCurrency(event.previousPrice)}</td><td className="break-words px-3 py-3 text-right font-medium tabular-nums text-neutral-900">{formatCurrency(event.newPrice)}</td><td className="break-words px-3 py-3 text-right"><Variation previous={event.previousPrice} next={event.newPrice}/></td></tr>)}</tbody></table></div>
        <div className="divide-y divide-neutral-100 sm:hidden">{events.map(event=><article key={event.id} className="space-y-2 p-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="text-[13px] font-semibold text-neutral-900">{event.productName}</h3><Variation previous={event.previousPrice} next={event.newPrice}/></div><p className="text-[11px] text-neutral-500">{dateFormat.format(new Date(event.recordedAt))} · {event.actorName??'Sistema / sin usuario registrado'}</p><div className="grid grid-cols-2 gap-3 text-[12px]"><div><span className="block text-[11px] text-neutral-500">Anterior</span>{event.previousPrice===null?'—':formatCurrency(event.previousPrice)}</div><div><span className="block text-[11px] text-neutral-500">Nuevo</span><span className="font-medium">{formatCurrency(event.newPrice)}</span></div></div></article>)}</div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 p-3 text-[12px] text-neutral-500"><Button size="sm" variant="secondary" disabled={history.page===1} onClick={history.previous}>Anterior</Button><span>Página {history.page} · Más recientes primero</span><Button size="sm" variant="secondary" disabled={!history.hasNext} onClick={history.next}>Siguiente</Button></div>
      </div>}
    <p className="text-[11px] leading-5 text-neutral-500">El primer precio registrado es el de alta cuando existe auditoría. No se estiman valores anteriores a los registros disponibles. Los productos archivados pueden aparecer en la vista general.</p>
  </section>;
}
function Variation({previous,next}:{previous:number|null;next:number}){
  if(previous===null)return <span className="text-[11px] text-neutral-500">Precio inicial</span>;
  const difference=next-previous;
  return <span className={'text-[12px] font-medium tabular-nums '+(difference<0?'text-emerald-700':difference>0?'text-amber-700':'text-neutral-500')}>{previous>0?percentFormat.format(difference/previous*100)+'%':(difference>0?'+':'')+formatCurrency(difference)}</span>;
}

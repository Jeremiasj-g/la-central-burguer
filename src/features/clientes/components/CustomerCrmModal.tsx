'use client';
import {Fragment,useCallback,useState} from 'react';
import {ChevronDown,ChevronRight} from 'lucide-react';
import {Modal} from '@/shared/components/ui/Modal';
import {Button} from '@/shared/components/ui/Button';
import {Select} from '@/shared/components/ui/Select';
import {TablePagination} from '@/shared/components/ui/TablePagination';
import {adminTabListClass,adminTabClass} from '@/shared/components/ui/admin-tab.styles';
import {ReportSortableHeader} from '@/features/reportes/components/ReportSortableHeader';
import {formatCurrency,formatDateTime} from '@/shared/utils/format.utils';
import {useCustomerQuery} from '../hooks/useCustomerQuery';
import {getCustomerCrm,type CustomerKind,type CustomerCrmEntry,type CrmOrderSort,type CrmProductSort,type CrmStatus} from '../services/customer-crm.service';

const statusNames:Record<string,string>={pendiente:'Pendiente',aceptado:'Aceptado',en_preparacion:'En preparación',listo:'Listo',en_camino:'En camino',entregado:'Entregado',cancelado:'Cancelado'};
const paymentNames:Record<string,string>={efectivo:'Efectivo',transferencia:'Transferencia',combinado:'Mixto',pedidosya:'PedidosYa'};
const date=(v:string|null)=>v?formatDateTime(v):'—';
const control='!h-10 !rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] !text-[12px] !shadow-none';
const tableClass='w-full min-w-[650px] table-fixed text-left text-[12px]';
const cell='px-4 py-3 align-top';
function SkeletonRows({columns}:{columns:number}){
 return <>{Array.from({length:10},(_,i)=><tr key={i} className="h-14 border-t border-neutral-100 animate-pulse motion-reduce:animate-none">{Array.from({length:columns},(_,j)=><td key={j} className={cell}><div className="h-3 w-full rounded bg-neutral-100"/><div className="mt-2 h-3 w-2/3 rounded bg-neutral-100"/></td>)}</tr>)}</>;
}
export function CustomerCrmModal({open,customer,kind,onClose}:{open:boolean;customer:CustomerCrmEntry;kind:CustomerKind;onClose:()=>void}){
 const [tab,setTab]=useState<'orders'|'products'>('orders');
 const [status,setStatus]=useState<CrmStatus>('all');
 const [orderPage,setOrderPage]=useState(1);
 const [productPage,setProductPage]=useState(1);
 const [orderSort,setOrderSort]=useState<{key:CrmOrderSort;descending:boolean}>({key:'date',descending:true});
 const [productSort,setProductSort]=useState<{key:CrmProductSort;descending:boolean}>({key:'units',descending:true});
 const [expanded,setExpanded]=useState<string|null>(null);
 const load=useCallback(()=>getCustomerCrm({kind,id:customer.id,status,orderPage,orderSort:orderSort.key,orderDesc:orderSort.descending,productPage,productSort:productSort.key,productDesc:productSort.descending}),[kind,customer.id,status,orderPage,orderSort,productPage,productSort]);
 const {data,previousData,loading,error,refresh}=useCustomerQuery(load);
 const s=(data??previousData)?.summary;
 function sortOrders(key:string){setOrderSort(v=>({key:key as CrmOrderSort,descending:v.key===key?!v.descending:key!=='code'&&key!=='status'}));setOrderPage(1);setExpanded(null);}
 function sortProducts(key:string){setProductSort(v=>({key:key as CrmProductSort,descending:v.key===key?!v.descending:key!=='name'}));setProductPage(1);}
 const metrics=[['Pedidos válidos',s?.purchases.toLocaleString('es-AR')],['Importe de pedidos',s?formatCurrency(s.amount):undefined],['Ticket promedio',s?formatCurrency(s.average):undefined],['Unidades',s?.units.toLocaleString('es-AR')]];
 return <Modal open={open} onClose={onClose} title={customer.name||'Ficha de cliente'} size="xl" theme="light" focusScrollMode="text-entry" panelClassName="!max-w-[1180px] !rounded-[20px] !shadow-[0_8px_24px_rgba(17,16,15,.12)]" bodyClassName="sm:!px-6 [scrollbar-gutter:stable] [overflow-anchor:none]" footerClassName="border-t border-neutral-100 px-4 py-3 sm:px-6" footer={<div className="flex justify-end"><Button type="button" variant="secondary" onClick={onClose}>Cerrar</Button></div>}>
  <div className="min-w-0 space-y-4 text-neutral-900">
   <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium text-neutral-500">{kind==='registered'?'Cuenta registrada':'Cliente de pedidos'}{kind==='commercial'&&customer.groupSize>1?' · '+customer.groupSize+' registros agrupados':''}</p><p className="mt-1 break-words text-sm">{customer.phone||'Sin teléfono'}{customer.email?' · '+customer.email:''}</p>{customer.address&&<p className="mt-1 break-words text-xs text-neutral-500">{customer.address}</p>}</div><span className="rounded-full bg-neutral-100 px-3 py-1 text-xs text-neutral-600">{s?s.purchases>=2?'Recurrente':s.purchases===1?'Una compra':'Sin compras':'—'}</span></div>
   <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{metrics.map(([label,value],i)=><div key={label} className={'min-w-0 rounded-[14px] border p-3 '+(i===1?'border-[#191b20] bg-[#191b20] text-white':'border-neutral-200 bg-white')}><p className={'text-[11px] '+(i===1?'text-white/70':'text-neutral-500')}>{label}</p>{loading&&!s?<div className={'mt-2 h-7 w-2/3 animate-pulse rounded motion-reduce:animate-none '+(i===1?'bg-white/15':'bg-neutral-100')}/>:<p className="mt-2 break-words text-[21px] font-semibold tabular-nums">{value??'—'}</p>}</div>)}</div>
   <div className="grid gap-3 border-y border-neutral-100 py-3 text-xs sm:grid-cols-3">
    <div><p className="text-neutral-500">Primera compra</p><p className="mt-1 font-medium">{date(s?.firstOrder??null)}</p></div>
    <div><p className="text-neutral-500">Última compra</p><p className="mt-1 font-medium">{date(s?.lastOrder??null)}</p></div>
    <div><p className="text-neutral-500">Producto más comprado</p><p className="mt-1 break-words font-medium">{s?.favorite??'—'}</p></div>
    <div><p className="text-neutral-500">Pedidos cancelados</p><p className="mt-1 font-medium tabular-nums">{s?.cancelled??'—'}</p></div>
    <div><p className="text-neutral-500">Pedidos pendientes</p><p className="mt-1 font-medium tabular-nums">{s?.pending??'—'}</p></div>
   </div>
   <p className="text-[11px] leading-5 text-neutral-500">Las métricas incluyen pedidos aceptados y posteriores, excluyendo pendientes y cancelados. Los importes son históricos, incluyen envío en el total del pedido y no equivalen a dinero cobrado. {kind==='commercial'?'Incluye los pedidos de todos los registros comerciales con el mismo teléfono normalizado.':'Solo se incluyen pedidos vinculados a esta cuenta.'}</p>
   <div role="tablist" aria-label="Historial del cliente" className={adminTabListClass}>{([{id:'orders',label:'Historial de pedidos'},{id:'products',label:'Productos comprados'}] as const).map(t=><button key={t.id} role="tab" id={'crm-tab-'+t.id} aria-controls={'crm-panel-'+t.id} aria-selected={tab===t.id} type="button" onClick={()=>setTab(t.id)} className={adminTabClass(tab===t.id)}>{t.label}</button>)}</div>
   {error&&<div role="alert" className="text-xs text-red-700">{error} <button type="button" onClick={()=>void refresh()} className="font-medium underline">Reintentar</button></div>}
   <section role="tabpanel" id="crm-panel-orders" aria-labelledby="crm-tab-orders" hidden={tab!=='orders'} className="space-y-3">
    <div className="flex flex-wrap items-end justify-between gap-2"><div className="w-48"><p className="mb-1 text-[11px] text-neutral-500">Estado del pedido</p><Select aria-label="Estado del pedido" variant="light" value={status} options={[{value:'all',label:'Todos'},{value:'valid',label:'Válidos'},{value:'pendiente',label:'Pendientes'},{value:'cancelado',label:'Cancelados'}]} onValueChange={v=>{setStatus(v as CrmStatus);setOrderPage(1);setExpanded(null);}} className={control}/></div><p className="text-xs text-neutral-500">{loading?'Consultando…':data?data.orderTotal+' pedidos':'—'}</p></div>
    <div className="overflow-hidden rounded-[14px] border border-neutral-200"><div className="overflow-x-auto"><table className={tableClass}>
      <colgroup>{[23,21,17,17,22].map((v,i)=><col key={i} style={{width:v+'%'}}/>)}</colgroup><thead className="bg-neutral-50 text-[11px] text-neutral-600"><tr>{([['code','Pedido'],['date','Fecha'],['status','Estado'],['total','Total']] as const).map(([k,label])=><ReportSortableHeader key={k} column={k} label={label} sort={orderSort} onSort={sortOrders} align={k==='total'?'right':'left'}/>)}<th scope="col" className="px-4 py-3 text-right font-medium">Detalle</th></tr></thead>
      <tbody>{loading?<SkeletonRows columns={5}/>:error?<tr><td colSpan={5} className="h-28 text-center text-neutral-500">Historial no disponible.</td></tr>:!data?.orders.length?<tr><td colSpan={5} className="h-28 text-center text-neutral-500">No hay pedidos con este filtro.</td></tr>:data.orders.map(o=><Fragment key={o.id}><tr className="border-t border-neutral-100 hover:bg-neutral-50 transition-colors duration-200 motion-reduce:transition-none"><td className={cell}><p className="break-all font-medium">{o.code}</p><p className="mt-1 text-[11px] text-neutral-500">{o.deliveryMethod==='delivery'?'Delivery':'Retiro / local'} · {paymentNames[o.payment]??o.payment}</p></td><td className={cell}>{date(o.createdAt)}</td><td className={cell}><span className={'rounded-full px-2 py-1 text-[11px] '+(o.status==='cancelado'?'bg-red-50 text-red-700':o.status==='pendiente'?'bg-amber-50 text-amber-800':'bg-emerald-50 text-emerald-700')}>{statusNames[o.status]??o.status}</span></td><td className={cell+' text-right tabular-nums'}>{formatCurrency(o.total)}</td><td className={cell+' text-right'}><Button type="button" variant="secondary" size="sm" aria-expanded={expanded===o.id} onClick={()=>setExpanded(v=>v===o.id?null:o.id)} className="!shadow-none !text-[11px]">{expanded===o.id?<ChevronDown size={14}/>:<ChevronRight size={14}/>} Productos ({o.items.length})</Button></td></tr>
       <tr hidden={expanded!==o.id}><td colSpan={5} className="border-t border-neutral-100 bg-neutral-50/70 px-4 py-3"><div className="space-y-2">{o.items.map(i=><div key={i.id} className="flex flex-wrap justify-between gap-2 text-xs"><span>{i.quantity} × {i.name} <span className="text-neutral-500">({formatCurrency(i.price)} c/u)</span></span><span className="tabular-nums">{formatCurrency(i.total)}</span></div>)}<div className="flex justify-between border-t border-neutral-200 pt-2 text-xs text-neutral-600"><span>Envío</span><span>{formatCurrency(o.deliveryCost)}</span></div></div></td></tr></Fragment>)}</tbody>
    </table></div><TablePagination page={data?.orderPage??orderPage} pageSize={10} totalItems={data?.orderTotal??0} onPageChange={v=>{setOrderPage(v);setExpanded(null);}}/></div>
   </section>
   <section role="tabpanel" id="crm-panel-products" aria-labelledby="crm-tab-products" hidden={tab!=='products'} className="space-y-3">
    <p className="text-xs text-neutral-500">Productos de pedidos válidos, agrupados por producto y nombre histórico. No se recalculan precios con el catálogo actual.</p>
    <div className="overflow-hidden rounded-[14px] border border-neutral-200"><div className="overflow-x-auto"><table className="w-full min-w-[520px] table-fixed text-left text-[12px]"><colgroup>{[46,18,18,18].map((v,i)=><col key={i} style={{width:v+'%'}}/>)}</colgroup><thead className="bg-neutral-50 text-[11px] text-neutral-600"><tr>{([['name','Producto'],['units','Unidades'],['orders','Pedidos'],['amount','Importe']] as const).map(([key,label])=><ReportSortableHeader key={key} column={key} label={label} sort={productSort} onSort={sortProducts} align={key==='name'?'left':'right'}/>)}</tr></thead><tbody>{loading?<SkeletonRows columns={4}/>:error?<tr><td colSpan={4} className="h-28 text-center text-neutral-500">Productos no disponibles.</td></tr>:!data?.products.length?<tr><td colSpan={4} className="h-28 text-center text-neutral-500">Sin productos comprados.</td></tr>:data.products.map(p=><tr key={p.key+':'+p.name} className="border-t border-neutral-100 hover:bg-neutral-50 transition-colors duration-200 motion-reduce:transition-none"><td className={cell+' break-words font-medium'}>{p.name}</td><td className={cell+' text-right tabular-nums'}>{p.units}</td><td className={cell+' text-right tabular-nums'}>{p.orders}</td><td className={cell+' text-right tabular-nums'}>{formatCurrency(p.amount)}</td></tr>)}</tbody></table></div><TablePagination page={data?.productPage??productPage} pageSize={10} totalItems={data?.productTotal??0} onPageChange={setProductPage}/></div>
   </section>
  </div>
 </Modal>;
}

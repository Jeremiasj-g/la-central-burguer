'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw, Search, Trash2, Eye } from 'lucide-react';
import { toast } from 'react-toastify';
import { AdminHistoryRequests } from '../components/AdminHistoryRequests';
import { CustomerCrmModal } from '../components/CustomerCrmModal';
import { useCustomerQuery } from '../hooks/useCustomerQuery';
import { getDirectoryPage,validateCustomerDraft,type CustomerKind,type CustomerActivity,type CustomerSortKey,type CustomerCrmEntry } from '../services/customer-crm.service';
import { ReportSortableHeader } from '@/features/reportes/components/ReportSortableHeader';
import { adminTabListClass,adminTabClass } from '@/shared/components/ui/admin-tab.styles';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import { formatCurrency,formatDateTime } from '@/shared/utils/format.utils';
import { Modal } from '@/shared/components/ui/Modal';
import { PasswordInput } from '@/shared/components/ui/PasswordInput';
import { Button } from '@/shared/components/ui/Button';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import {
  adminUpdateCustomer, adminCreateCustomerAccount,
  adminDeleteCommercialCustomer, type CustomerDirectoryEntry,
} from '../services/customer-account.service';

const blank={id:'',name:'',email:'',phone:'',address:'',createdAt:'',orders:0};
const control='!h-10 !w-full !rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] !px-3 !text-[13px] !text-neutral-900 !shadow-none transition-colors duration-200 motion-reduce:transition-none placeholder:!text-neutral-400 focus:!bg-white focus:!border-central-orange';
const field=(name:string,value:string,onChange:(value:string)=>void,placeholder:string,required=false,readOnly=false)=>
  <label className="block space-y-1.5 text-[11px] font-medium text-neutral-600">{name}
   <Input value={value} required={required} readOnly={readOnly} maxLength={name==='Dirección de referencia'?240:name==='Nombre completo'?120:40}
    placeholder={placeholder} onChange={e=>onChange(e.target.value)} className={control}/>
  </label>;
type EditableCustomer=CustomerDirectoryEntry & {groupSize?:number};
type View={search:string;activity:CustomerActivity;sort:{key:CustomerSortKey;descending:boolean};page:number};
const initialView=():View=>({search:'',activity:'all',sort:{key:'createdAt',descending:true},page:1});
export function CustomerAdminPage(){
 const [tab,setTab]=useState<CustomerKind>('registered');
 const [historyOpen,setHistoryOpen]=useState(false);
 const [views,setViews]=useState<Record<CustomerKind,View>>(()=>({registered:initialView(),commercial:initialView()}));
 const view=views[tab];
 const [debounced,setDebounced]=useState({kind:tab,search:''});
 const search=debounced.kind===tab?debounced.search:view.search;
 useEffect(()=>{const t=window.setTimeout(()=>setDebounced({kind:tab,search:view.search}),250);return ()=>window.clearTimeout(t);},[tab,view.search]);
 const setView=(update:Partial<View>)=>setViews(v=>({...v,[tab]:{...v[tab],...update}}));
 const load=useCallback(()=>getDirectoryPage({kind:tab,search,activity:view.activity,sort:view.sort.key,descending:view.sort.descending,page:view.page}),[tab,search,view.activity,view.sort,view.page]);
 const {data,previousData,loading,error,refresh}=useCustomerQuery(load);
 const waiting=loading||search!==view.search;
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const [editing,setEditing]=useState<EditableCustomer|null>(null);
 const [original,setOriginal]=useState<EditableCustomer|null>(null);
 const [creating,setCreating]=useState(false);
 const [password,setPassword]=useState('');
 const [deleting,setDeleting]=useState<CustomerDirectoryEntry|null>(null);
 const [profile,setProfile]=useState<{customer:CustomerCrmEntry;kind:CustomerKind}|null>(null);
 const [profileOpen,setProfileOpen]=useState(false);
 const [profileVersion,setProfileVersion]=useState(0);
 useEffect(()=>{if(profileOpen)return;const t=window.setTimeout(()=>setProfile(null),220);return ()=>window.clearTimeout(t);},[profileOpen]);
 const [formError,setFormError]=useState('');
 const dirty=Boolean(editing&&original&&(JSON.stringify(editing)!==JSON.stringify(original)||(creating&&password.length>0)));
 const requestNavigation=useAdminUnsavedChanges(dirty||busy);
 const switchTab=(next:CustomerKind)=>{if(!lock.current&&(next!==tab||historyOpen))requestNavigation(()=>{setHistoryOpen(false);setEditing(null);setOriginal(null);setCreating(false);setPassword('');setFormError('');setTab(next);});};
 const sortBy=(key:string)=>setView({sort:{key:key as CustomerSortKey,descending:view.sort.key===key?!view.sort.descending:['createdAt','orders','amount','lastOrder'].includes(key)},page:1});
 function edit(row?:EditableCustomer){
  if(lock.current)return;
  setFormError('');
  const value=row??{...blank};
  setOriginal({...value});
  setEditing({...value});
  setCreating(!row);
  setPassword('');
 }
 const close=()=>{if(!lock.current)requestNavigation(()=>{setEditing(null);setOriginal(null);setCreating(false);setPassword('');setFormError('');});};
 async function save(event:React.FormEvent){
  event.preventDefault();
  if(!editing||lock.current)return;
  const invalid=validateCustomerDraft(tab,creating,editing,password);
  if(invalid){setFormError(invalid);return;}
  lock.current=true;setBusy(true);setFormError('');
  try{
   if(creating){
    await adminCreateCustomerAccount({name:editing.name.trim(),email:(editing.email??'').trim().toLowerCase(),password,phone:editing.phone.trim(),address:(editing.address??'').trim()});
    setTab('registered');setViews(v=>({...v,registered:initialView()}));
   }else await adminUpdateCustomer(tab,editing.id,editing.name,editing.phone,editing.address??'');
   setEditing(null);setOriginal(null);setCreating(false);setPassword('');
   toast.success(creating?'Cuenta creada. El cliente puede iniciar sesión con correo y contraseña.':'Datos del cliente guardados.');
   await refresh();
  }catch(e){setFormError(e instanceof Error?e.message:'No se pudo guardar el cliente.');}
  finally{lock.current=false;setBusy(false);}
 }
 async function remove(){
  if(!deleting||lock.current)return;
  lock.current=true;setBusy(true);
  try{await adminDeleteCommercialCustomer(deleting.id);toast.success('Cliente eliminado.');setDeleting(null);await refresh();}
  catch(e){toast.error(e instanceof Error?e.message:'No se pudo eliminar el cliente.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <main className="w-full min-w-0 space-y-5">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <h1 className="text-[27px] font-semibold tracking-tight text-neutral-950">Clientes</h1>
   {!historyOpen&&<div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" size="sm" disabled={waiting||busy} onClick={()=>void refresh()} className="!shadow-none"><RefreshCw size={14}/>Actualizar</Button><Button type="button" size="sm" disabled={busy} onClick={()=>edit()} className="!shadow-none"><Plus size={15}/>Crear cuenta</Button></div>}
  </div>
  <div role="tablist" aria-label="Tipo de cliente" className={adminTabListClass}>{([{id:'registered',label:'Cuentas registradas'},{id:'commercial',label:'Clientes de pedidos'}] as const).map(item=><button key={item.id} type="button" role="tab" id={'customer-tab-'+item.id} aria-controls="customer-directory-panel" aria-selected={!historyOpen&&tab===item.id} disabled={busy} onClick={()=>switchTab(item.id)} className={adminTabClass(!historyOpen&&tab===item.id)}>{item.label} <span className="ml-1 text-[11px] tabular-nums text-neutral-400">{(data??previousData)?.[item.id]??'—'}</span></button>)}<button type="button" role="tab" id="customer-tab-history" aria-controls="customer-history-panel" aria-selected={historyOpen} disabled={busy} className={adminTabClass(historyOpen)} onClick={()=>{if(!lock.current)requestNavigation(()=>{setEditing(null);setOriginal(null);setCreating(false);setPassword('');setHistoryOpen(true);});}}>Solicitudes de historial</button></div>
  {historyOpen&&<section role="tabpanel" id="customer-history-panel" aria-labelledby="customer-tab-history"><AdminHistoryRequests onChanged={()=>void refresh()}/></section>}
  <section hidden={historyOpen} role="tabpanel" id="customer-directory-panel" aria-labelledby={'customer-tab-'+tab} className="min-w-0 space-y-3">
   <div className="flex flex-wrap items-end justify-between gap-3"><label className="min-w-[220px] flex-1 text-[11px] font-medium text-neutral-500">Buscar cliente<div className="mt-1 flex items-center gap-2 rounded-[11px] border border-neutral-200 bg-white px-3 focus-within:border-central-orange"><Search size={15} className="text-neutral-400"/><Input value={view.search} maxLength={200} onChange={e=>setView({search:e.target.value,page:1})} placeholder="Nombre, correo, teléfono o dirección" className="!h-10 !border-0 !bg-transparent !px-0 !text-[13px] !text-neutral-900 !shadow-none !ring-0 placeholder:!text-neutral-400"/></div></label><div className="w-full sm:w-52"><p className="mb-1 text-[11px] font-medium text-neutral-500">Actividad de compra</p><Select aria-label="Actividad de compra" variant="light" value={view.activity} options={[{value:'all',label:'Todos'},{value:'none',label:'Sin compras'},{value:'one',label:'Una compra'},{value:'repeat',label:'Recurrentes (2 o más)'}]} onValueChange={v=>setView({activity:v as CustomerActivity,page:1})} className={control} contentClassName="!shadow-[0_4px_14px_rgba(17,16,15,.08)]"/></div><button type="button" disabled={!view.search&&view.activity==='all'} className="min-h-10 text-xs font-medium text-central-ember hover:underline focus-visible:outline-central-orange disabled:opacity-40" onClick={()=>{setView({search:'',activity:'all',page:1});setDebounced({kind:tab,search:''});}}>Limpiar filtros</button></div>
   <p className="min-h-4 text-xs text-neutral-500">{waiting?'Consultando clientes…':error?'No disponible':(data?.total??0).toLocaleString('es-AR')+' resultados'}</p>
   {error&&<p role="alert" className="text-xs text-red-700">{error} <button type="button" onClick={()=>void refresh()} className="font-medium underline">Reintentar</button></p>}
   <div className="overflow-hidden rounded-[15px] border border-neutral-200/80 bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[980px] table-fixed text-[12px]">
    <colgroup>{[20,15,16,9,12,14,14].map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup>
    <thead className="bg-neutral-50 text-[11px] text-neutral-600"><tr>{([['name','Cliente'],['phone','Teléfono'],['address','Dirección'],['orders','Pedidos'],['amount','Importe'],['lastOrder','Última compra']] as const).map(([key,label])=><ReportSortableHeader key={key} column={key} label={label} sort={view.sort} onSort={sortBy} align={key==='orders'||key==='amount'?'right':'left'}/>)}<th scope="col" className="px-4 py-3 text-right font-medium">Acciones</th></tr></thead>
    <tbody>{waiting?Array.from({length:10},(_,i)=><tr key={i} className="h-[66px] animate-pulse border-t border-neutral-100 motion-reduce:animate-none">{Array.from({length:7},(_,j)=><td key={j} className="px-4 py-3"><div className="h-3 rounded bg-neutral-100"/><div className="mt-2 h-3 w-2/3 rounded bg-neutral-100"/></td>)}</tr>):error?<tr><td colSpan={7} className="h-32 text-center text-neutral-500">Directorio no disponible.</td></tr>:!data?.rows.length?<tr><td colSpan={7} className="h-32 text-center text-neutral-500">{view.search||view.activity!=='all'?'No encontramos clientes con estos filtros.':'Todavía no hay clientes.'}</td></tr>:data.rows.map(row=><tr key={row.id} className="border-t border-neutral-100 transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-50/50">
     <td className="px-4 py-3"><p className="break-words font-medium text-neutral-900">{row.name||'Sin nombre'}</p><p className="mt-1 truncate text-[11px] text-neutral-500" title={row.email??''}>{row.email||'Sin correo'}</p>{tab==='commercial'&&row.groupSize>1&&<p className="mt-1 text-[11px] text-neutral-500">{row.groupSize} registros agrupados</p>}</td><td className="break-words px-4 py-3 text-neutral-600">{row.phone||'—'}</td><td className="truncate px-4 py-3 text-neutral-600" title={row.address??''}>{row.address||'—'}</td><td className="px-4 py-3 text-right tabular-nums">{row.orders}</td><td className="px-4 py-3 text-right tabular-nums">{formatCurrency(row.amount)}</td><td className="px-4 py-3 text-neutral-600">{row.lastOrder?formatDateTime(row.lastOrder):'—'}</td>
     <td className="px-3 py-3"><div className="flex flex-wrap justify-end gap-1.5"><Button type="button" size="sm" variant="secondary" onClick={()=>{setProfile({customer:row,kind:tab});setProfileVersion(v=>v+1);setProfileOpen(true);}} className="!h-8 !px-2 !text-[11px] !shadow-none"><Eye size={14}/>Ficha</Button><Button type="button" size="sm" variant="secondary" onClick={()=>edit(row)} className="!h-8 !px-2 !text-[11px] !shadow-none">Editar</Button>{tab==='commercial'&&row.orders===0&&row.groupSize===1&&<Button type="button" size="sm" variant="danger" aria-label={'Eliminar '+row.name} title="Eliminar cliente sin historial" onClick={()=>setDeleting(row)} className="!h-8 !px-2 !shadow-none"><Trash2 size={14}/></Button>}</div></td></tr>)}</tbody>
    </table></div><TablePagination page={data?.page??view.page} pageSize={10} totalItems={data?.total??0} onPageChange={v=>setView({page:v})}/></div>
   <p className="text-[11px] leading-5 text-neutral-500">Importes de pedidos aceptados y posteriores, no cobros. Los clientes de pedidos se agrupan por teléfono normalizado de Corrientes. Las cuentas registradas solo recuperan pedidos históricos mediante una solicitud de verificación.</p>
  </section>
  {profile&&<CustomerCrmModal key={profile.kind+profile.customer.id+profileVersion} open={profileOpen} customer={profile.customer} kind={profile.kind} onClose={()=>setProfileOpen(false)}/>}
  <Modal open={editing!==null} onClose={close} theme="light" title={creating?'Crear cuenta de cliente':'Editar cliente'} size="sm" focusScrollMode="text-entry" panelClassName="!rounded-[20px] !shadow-[0_8px_24px_rgba(17,16,15,.12)]"
   footer={<div className="flex justify-end gap-2 border-t border-neutral-100 px-4 py-4 sm:px-5">
    <Button type="button" size="sm" variant="secondary" onClick={close} disabled={busy}>Cancelar</Button>
    <Button form="customer-admin-form" size="sm" type="submit" disabled={busy||!dirty}>{busy?'Guardando…':creating?'Crear cliente':'Guardar cambios'}</Button>
   </div>}>
   {editing&&<form id="customer-admin-form" onSubmit={event=>void save(event)} className="space-y-4"><fieldset disabled={busy} className="min-w-0 space-y-4">
    {formError&&<p role="alert" className="text-xs text-red-700">{formError}</p>}
    {field('Nombre completo',editing.name,value=>setEditing({...editing,name:value}),'Nombre y apellido',true)}
    {creating&&<label className="block space-y-1.5 text-[11px] font-medium text-neutral-600">Correo de acceso
      <Input type="email" required autoComplete="email" value={editing.email??''} onChange={event=>setEditing({...editing,email:event.target.value})} maxLength={254} placeholder="cliente@correo.com" className={control}/>
    </label>}
    {creating&&<label className="block space-y-1.5 text-[11px] font-medium text-neutral-600">Contraseña inicial
      <PasswordInput variant="light" value={password} onChange={event=>setPassword(event.target.value)} placeholder="Mínimo 8 caracteres" minLength={8} autoComplete="new-password" required/>
    </label>}
    {field('Teléfono',editing.phone,value=>setEditing({...editing,phone:value}),'Ej.: 3794123456',creating||tab==='commercial',!creating&&tab==='commercial'&&(editing.groupSize??1)>1)}
    {!creating&&tab==='commercial'&&(editing.groupSize??1)>1&&<p className="text-[11px] leading-5 text-neutral-500">Este número reúne varios registros históricos. Para evitar separar compras por error, el teléfono no se puede cambiar desde esta ficha.</p>}
    {field('Dirección de referencia',editing.address??'',value=>setEditing({...editing,address:value}),'Calle, número y localidad')}
    {!creating&&editing.email&&<p className="text-[11px] leading-5 text-neutral-500">Correo asociado: {editing.email}. Los correos de cuentas registradas deben cambiarse mediante verificación de Supabase Auth.</p>}
    <p className="text-[11px] leading-5 text-neutral-500">{creating?'Se creará una cuenta para iniciar sesión con correo y contraseña. Los pedidos anteriores no se vinculan automáticamente por teléfono.':'La dirección de referencia no modifica los datos de entrega de pedidos anteriores.'}</p>
   </fieldset></form>}
  </Modal>
  <ConfirmDialog open={Boolean(deleting)} theme="light" tone="danger" title="Eliminar cliente"
   description="Solo se puede eliminar un cliente comercial que no tenga pedidos históricos. ¿Querés continuar?"
   confirmLabel="Eliminar" onConfirm={remove} onCancel={()=>{if(!lock.current)setDeleting(null);}} isLoading={busy}/>
 </main>;
}

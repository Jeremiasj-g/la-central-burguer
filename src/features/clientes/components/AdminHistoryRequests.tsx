'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Copy,RefreshCw,MessageCircle} from 'lucide-react';
import {Button} from '@/shared/components/ui/Button';
import {Input} from '@/shared/components/ui/Input';
import {Select} from '@/shared/components/ui/Select';
import {Modal} from '@/shared/components/ui/Modal';
import {TablePagination} from '@/shared/components/ui/TablePagination';
import {formatDateTime} from '@/shared/utils/format.utils';
import {useCustomerQuery} from '../hooks/useCustomerQuery';
import {getAdminHistoryPage,adminHistoryAction,historyStatusLabels,whatsappPhone,type AdminHistoryRequest,type HistoryFilter,type HistoryAction} from '../services/customer-history.service';
const control='!h-10 !rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] !text-neutral-900 !shadow-none placeholder:!text-neutral-400';
const options=[{value:'active',label:'Pendientes de resolución'},{value:'all',label:'Todas'},...Object.entries(historyStatusLabels).map(([value,label])=>({value,label}))];
const actions:Record<HistoryAction,string>={generate:'Generar código',approve:'Confirmar verificación manual',reject:'Rechazar solicitud',revoke:'Revocar código'};
export function AdminHistoryRequests({onChanged}:{onChanged:()=>void}){
 const [status,setStatus]=useState<HistoryFilter>('active');
 const [search,setSearch]=useState(''),[query,setQuery]=useState('');
 const [page,setPage]=useState(1);
 useEffect(()=>{const t=window.setTimeout(()=>setQuery(search),250);return ()=>window.clearTimeout(t);},[search]);
 const load=useCallback(()=>getAdminHistoryPage(status,query,page),[status,query,page]);
 const {data,loading,error,refresh}=useCustomerQuery(load);
 const [target,setTarget]=useState<AdminHistoryRequest|null>(null);
 const [open,setOpen]=useState(false);
 const [action,setAction]=useState<HistoryAction|null>(null);
 const [note,setNote]=useState('');
 const [code,setCode]=useState('');
 const [message,setMessage]=useState('');
 const [failure,setFailure]=useState('');
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 function select(row:AdminHistoryRequest){setTarget(row);setOpen(true);setAction(null);setNote('');setCode('');setFailure('');setMessage('');}
 function close(){if(lock.current)return;setOpen(false);setCode('');setNote('');setAction(null);}
 const active=target&&['pending','code_ready','blocked'].includes(target.status);
 const eligible=active&&target.phoneMatches&&!target.phoneReserved;
 const wa=target?whatsappPhone(target.phone):null;
 async function execute(){
  if(!target||!action||lock.current)return;
  lock.current=true;setBusy(true);setFailure('');setMessage('');
  try{const result=await adminHistoryAction(target.id,action,note);
   if(result.code){setCode(result.code);setTarget({...target,status:'code_ready',attempts:0});setMessage('Código generado. Copialo y envialo al número indicado. No se volverá a mostrar.');}
   else if(result.request){setCode('');setTarget({...target,...result.request,method:action==='approve'?'manual':target.method,note:note.trim()||null});setMessage(action==='approve'?'Historial vinculado correctamente.':'Solicitud actualizada.');}
   setAction(null);setNote('');await refresh();onChanged();
  }catch(e){setFailure(e instanceof Error?e.message:'No se pudo completar la acción.');}
  finally{lock.current=false;setBusy(false);}
 }
 async function copy(){try{await navigator.clipboard.writeText('La Central Burger: tu código para recuperar el historial de compras es '+code+'. Ingresalo en Mi cuenta → Mis pedidos. No lo compartas con terceros.');setMessage('Mensaje copiado. Envialo por WhatsApp al teléfono de la solicitud.');}catch{setFailure('No se pudo copiar. Seleccioná el código y copialo manualmente.');}}
 const waiting=loading||search!==query;
 return <section aria-label="Solicitudes de historial" className="min-w-0 space-y-3">
  <div className="flex flex-wrap items-end gap-3"><label className="min-w-[220px] flex-1 text-xs text-neutral-500">Buscar solicitud<Input value={search} maxLength={200} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Cliente, correo o teléfono" className={'!mt-1 '+control}/></label><div className="w-full sm:w-60"><p className="mb-1 text-xs text-neutral-500">Estado</p><Select aria-label="Estado de solicitud" value={status} onValueChange={v=>{setStatus(v as HistoryFilter);setPage(1);}} options={options} variant="light" className={control}/></div><Button type="button" variant="secondary" size="sm" onClick={()=>void refresh()} disabled={waiting}><RefreshCw size={14}/>Actualizar</Button></div>
  <p className="text-xs text-neutral-500">{data?.active??'—'} solicitudes activas · Ordenadas de más recientes a más antiguas</p>
  {error&&<p role="alert" className="text-xs text-red-700">{error} <button type="button" className="underline" onClick={()=>void refresh()}>Reintentar</button></p>}
  <div className="overflow-hidden rounded-[15px] border border-neutral-200 bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[800px] table-fixed text-left text-xs"><colgroup>{[26,17,20,14,13,10].map((v,i)=><col key={i} style={{width:v+'%'}}/>)}</colgroup><thead className="bg-neutral-50 text-neutral-500"><tr>{['Cliente','Teléfono','Solicitud','Estado','Pedidos','Acción'].map((label,i)=><th key={label} scope="col" className={'px-3 py-3 font-medium '+(i===4?'text-right':'')}>{label}</th>)}</tr></thead><tbody>{waiting?Array.from({length:10},(_,i)=><tr key={i} className="h-16 border-t border-neutral-100 animate-pulse motion-reduce:animate-none">{Array.from({length:6},(_,j)=><td key={j} className="px-3 py-3"><div className="h-3 rounded bg-neutral-100"/><div className="mt-2 h-3 w-2/3 rounded bg-neutral-100"/></td>)}</tr>):error?<tr><td colSpan={6} className="h-24 text-center text-neutral-500">Solicitudes no disponibles.</td></tr>:!data?.rows.length?<tr><td colSpan={6} className="h-24 text-center text-neutral-500">No hay solicitudes con estos filtros.</td></tr>:data.rows.map(r=><tr key={r.id} className="border-t border-neutral-100 transition-colors duration-200 hover:bg-neutral-50 motion-reduce:transition-none"><td className="px-3 py-3"><p className="break-words font-medium">{r.name}</p><p className="truncate text-[11px] text-neutral-500" title={r.email??''}>{r.email}</p></td><td className="px-3 py-3 tabular-nums">{r.phone}</td><td className="px-3 py-3 text-neutral-600">{formatDateTime(r.createdAt)}</td><td className="px-3 py-3"><span className={'rounded-full px-2 py-1 text-[11px] '+(r.status==='verified'?'bg-emerald-50 text-emerald-700':r.status==='blocked'?'bg-red-50 text-red-700':'bg-neutral-100 text-neutral-700')}>{historyStatusLabels[r.status]}</span></td><td className="px-3 py-3 text-right tabular-nums">{r.status==='verified'?r.linkedCount:r.availableOrders}</td><td className="px-3 py-3"><Button type="button" size="sm" variant="secondary" className="!px-2 !shadow-none" onClick={()=>select(r)}>Ver</Button></td></tr>)}</tbody></table></div><TablePagination page={data?.page??page} pageSize={10} totalItems={data?.total??0} onPageChange={setPage}/></div>
  {target&&<Modal open={open} onClose={close} title="Solicitud de historial" size="md" theme="light" focusScrollMode="text-entry" panelClassName="!rounded-[20px] !shadow-[0_8px_24px_rgba(17,16,15,.12)]" footerClassName="border-t border-neutral-100 px-4 py-3" footer={<div className="flex justify-end"><Button type="button" variant="secondary" disabled={busy} onClick={close}>Cerrar</Button></div>}>
   <div className="space-y-4 text-xs"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-base font-semibold">{target.name}</p><p className="mt-1 break-all text-neutral-500">{target.email}</p><p className="mt-2 text-sm font-medium tabular-nums">{target.phone}</p></div><p className="text-neutral-600">{historyStatusLabels[target.status]}</p></div>
    <div className="grid grid-cols-2 gap-3 border-y border-neutral-100 py-3"><div><p className="text-neutral-500">Pedidos sin vincular</p><p className="mt-1 text-lg font-semibold tabular-nums">{target.availableOrders}</p></div><div><p className="text-neutral-500">Vinculados a otras cuentas</p><p className="mt-1 text-lg font-semibold tabular-nums">{target.otherAccountOrders}</p></div></div>
    {target.phoneReserved&&<p role="alert" className="text-red-700">Este teléfono ya fue verificado por otra cuenta. No se puede reasignar automáticamente.</p>}
    {!target.phoneMatches&&<p role="alert" className="text-red-700">El teléfono del perfil cambió. No generes códigos para esta solicitud.</p>}
    {target.otherAccountOrders>0&&<p className="text-neutral-500">Los pedidos que pertenecen a otra cuenta se conservarán sin cambios.</p>}
    {target.status==='verified'&&<p className="text-emerald-700">{target.linkedCount} pedidos recuperados · {target.method==='manual'?'Verificación manual':'Código de seguridad'}</p>}
    {target.note&&<p className="break-words text-neutral-500">Observación: {target.note}</p>}
    {active&&<><p className="leading-5 text-neutral-500">Contactá al número de esta solicitud, no a otro número indicado por el solicitante. Verificá la titularidad antes de aprobar manualmente.</p>
     {wa&&<a href={'https://wa.me/'+wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-[11px] border border-neutral-200 px-3 font-medium text-emerald-700 hover:bg-emerald-50"><MessageCircle size={16}/>Abrir WhatsApp</a>}
     {code&&<div className="border-y border-neutral-100 py-4"><p className="text-neutral-500">Código de un solo uso, sin vencimiento automático</p><p className="my-2 select-all text-3xl font-semibold tracking-[.3em] tabular-nums">{code}</p><Button type="button" size="sm" variant="secondary" onClick={()=>void copy()}><Copy size={14}/>Copiar mensaje</Button></div>}
     {!action?<div className="flex flex-wrap gap-2"><Button type="button" size="sm" disabled={!eligible||busy} onClick={()=>setAction('generate')}>{target.status==='code_ready'?'Generar nuevo código':'Generar código'}</Button><Button type="button" size="sm" variant="secondary" disabled={!eligible||busy} onClick={()=>setAction('approve')}>Verificación manual</Button>{target.status==='code_ready'&&<Button type="button" size="sm" variant="secondary" onClick={()=>setAction('revoke')}>Revocar código</Button>}<Button type="button" size="sm" variant="danger" onClick={()=>setAction('reject')}>Rechazar</Button></div>:<div className="space-y-3 border-t border-neutral-100 pt-4"><h3 className="text-sm font-semibold">{actions[action]}</h3><p className="leading-5 text-neutral-600">{action==='generate'?'Generar un nuevo código invalida cualquier código anterior. Enviá el nuevo únicamente al teléfono indicado.':action==='approve'?'Confirmá únicamente si comprobaste la titularidad mediante contacto independiente al número. Se vincularán los pedidos sin propietario.':action==='revoke'?'El código actual dejará de funcionar. La solicitud seguirá pendiente.':'Se cerrará la solicitud y se invalidará el código.'}</p>{(action==='approve'||action==='reject')&&<label className="block text-neutral-600">{action==='approve'?'Cómo verificaste la titularidad (obligatorio, sin códigos ni datos sensibles)':'Motivo (opcional)'}<textarea value={note} maxLength={500} disabled={busy} onChange={e=>setNote(e.target.value)} className="mt-1 min-h-20 w-full rounded-[11px] border border-neutral-200 bg-[#f7f7f9] p-3 text-neutral-900 outline-none focus:border-central-orange"/></label>}<div className="flex flex-wrap justify-end gap-2"><Button type="button" size="sm" variant="secondary" disabled={busy} onClick={()=>{setAction(null);setNote('');}}>Volver</Button><Button type="button" size="sm" variant={action==='reject'?'danger':'primary'} disabled={busy||(action==='approve'&&note.trim().length<10)} onClick={()=>void execute()}>{busy?'Procesando…':'Confirmar'}</Button></div></div>}
    </>}
    <p aria-live="polite" className={failure?'text-red-700':'text-neutral-600'}>{failure||message}</p>
   </div>
  </Modal>}
 </section>;
}

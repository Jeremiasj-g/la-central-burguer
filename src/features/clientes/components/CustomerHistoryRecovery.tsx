'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {ShieldCheck,RefreshCw} from 'lucide-react';
import {useCustomerQuery} from '../hooks/useCustomerQuery';
import {getHistoryRequest,requestHistory,cancelHistory,verifyHistory,type HistoryRequest} from '../services/customer-history.service';

export function CustomerHistoryRecovery({phone,dark,onRecovered}:{phone:string;dark:boolean;onRecovered:()=>Promise<void>}){
 const load=useCallback(()=>getHistoryRequest(),[]);
 const {data,loading,error,refresh}=useCustomerQuery(load);
 const [local,setLocal]=useState<HistoryRequest|null|undefined>(undefined);
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const [code,setCode]=useState('');
 const [message,setMessage]=useState('');
 const [failure,setFailure]=useState('');
 const current=local===undefined?data:local;
 const active=Boolean(current&&['pending','code_ready','blocked'].includes(current.status));
 const muted=dark?'text-white/60':'text-neutral-500';
 const border=dark?'border-white/10':'border-neutral-200';
 const primary='inline-flex min-h-10 items-center justify-center rounded-[11px] bg-central-orange px-4 text-[12px] font-semibold text-[#171717] transition-colors duration-200 motion-reduce:transition-none hover:brightness-110 disabled:opacity-45';
 const secondary='inline-flex min-h-10 items-center justify-center gap-2 rounded-[11px] border px-3 text-xs font-medium transition-colors duration-200 motion-reduce:transition-none disabled:opacity-45 '+(dark?'border-white/15 text-white/80 hover:bg-white/5':'border-neutral-200 text-neutral-700 hover:bg-neutral-50');
 async function run(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setFailure('');setMessage('');try{await action();}catch(e){setFailure(e instanceof Error?e.message:'No se pudo completar la operación.');}finally{lock.current=false;setBusy(false);}}
 const reload=useCallback(async()=>{setLocal(undefined);await refresh();},[refresh]);
 useEffect(()=>{const focus=()=>{if(!lock.current)void reload();};window.addEventListener('focus',focus);return ()=>window.removeEventListener('focus',focus);},[reload]);
 useEffect(()=>{if(data?.status==='verified')void onRecovered().catch(()=>setFailure('El historial ya está vinculado. Volvé a cargar la página para consultar los pedidos.'));},[data?.id,data?.status,onRecovered]);
 return <section aria-label="Recuperar historial" className={'mb-5 border-y py-5 '+border}>
  <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="flex items-center gap-2 text-[15px] font-semibold"><ShieldCheck size={18} className="text-central-orange"/>Recuperar mis compras anteriores</h2><p className={'mt-2 text-[12px] leading-5 '+muted}>Si compraste sin iniciar sesión, solicitá la vinculación de tu historial con esta cuenta.</p></div><button type="button" aria-label="Actualizar solicitud" onClick={()=>void reload()} disabled={busy||loading} className={secondary}><RefreshCw size={14}/>Actualizar</button></div>
  {loading&&local===undefined?<div className={'mt-4 h-20 animate-pulse rounded-[11px] motion-reduce:animate-none '+(dark?'bg-white/5':'bg-neutral-100')}/>:error&&local===undefined?<p role="alert" className={'mt-3 text-xs '+(dark?'text-red-300':'text-red-700')}>{error}</p>:<>
   <p className={'mt-4 text-xs '+muted}>Teléfono del perfil: <span className={dark?'text-white':'text-neutral-900'}>{phone||'Sin teléfono'}</span></p>
   {active&&current&&!current.phoneMatches?<p className={'mt-2 text-xs '+muted}>El teléfono cambió. Cancelá esta solicitud antes de enviar una nueva.</p>:current?.status==='verified'?<p className={'mt-3 flex items-center gap-2 text-sm '+(dark?'text-emerald-300':'text-emerald-700')}><ShieldCheck size={17}/>Última solicitud verificada. {current.linkedCount} pedidos recuperados.</p>:current?.status==='pending'?<p className={'mt-3 text-xs '+muted}>Solicitud pendiente. El equipo verificará tu teléfono por WhatsApp. Podés volver cuando quieras.</p>:current?.status==='blocked'?<p className={'mt-3 text-xs '+muted}>El código fue bloqueado por intentos incorrectos. Pedile al equipo un nuevo código.</p>:current?.status==='rejected'?<p className={'mt-3 text-xs '+muted}>No se pudo completar la solicitud. Contactá al negocio para revisar el caso.</p>:null}
   {current?.status==='code_ready'&&current.phoneMatches&&<form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void run(async()=>{const result=await verifyHistory(current.id,code);setLocal(result.request);setCode('');if(result.ok){setMessage('Historial recuperado correctamente.');try{await onRecovered();}catch{setFailure('El historial ya está vinculado. Volvé a cargar la página para consultar los pedidos.');}}else setFailure(result.remaining===0?'Código bloqueado. Solicitá otro al equipo.':'Código incorrecto. Intentos restantes: '+result.remaining);});}}>
    <label className={'block max-w-[200px] flex-1 text-xs '+muted}>Código de seguridad<input aria-label="Código de seguridad" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} disabled={busy} placeholder="000000" className={'mt-1 h-11 w-full rounded-[11px] border px-3 text-center text-lg tabular-nums tracking-[.3em] outline-none focus:border-central-orange '+(dark?'border-white/15 bg-[#1d1d1d] text-white placeholder:text-white/30':'border-neutral-200 bg-[#f8f8fa] text-neutral-900 placeholder:text-neutral-400')}/></label>
    <button type="submit" className={primary} disabled={busy||code.length!==6}>Verificar código</button>
    <p className={'w-full text-[11px] '+muted}>Cuando recibas el código por WhatsApp, ingresalo acá. No vence, pero solo se puede usar una vez.</p>
   </form>}
   {current?.status==='verified'&&<p className={'mt-2 text-xs leading-5 '+muted}>¿Volviste a comprar como invitado? Podés solicitar otra recuperación. Solo se añadirán pedidos que todavía no estén vinculados.</p>}
   <div className="mt-3 flex flex-wrap gap-2">
    {!active&&<button type="button" disabled={busy||!phone.trim()} onClick={()=>void run(async()=>{setCode('');setLocal(await requestHistory());setMessage('Solicitud enviada.');})} className={primary}>{busy?'Procesando…':current?.status==='verified'?'Solicitar nuevas compras':'Solicitar historial'}</button>}
    {active&&current&&<button type="button" disabled={busy} className={secondary} onClick={()=>void run(async()=>{await cancelHistory(current.id);setLocal({...current,status:'cancelled'});setCode('');setMessage('Solicitud cancelada.');})}>Cancelar solicitud</button>}
   </div>
  </>}
  <div aria-live="polite" className="min-h-5 pt-2 text-xs">{failure?<p role="alert" className={dark?'text-red-300':'text-red-700'}>{failure}</p>:message?<p className={muted}>{message}</p>:null}</div>
 </section>;
}

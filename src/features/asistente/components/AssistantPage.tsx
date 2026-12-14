'use client';

import { useEffect, useRef, useState } from 'react';
import { AssistantRuntimeProvider, useExternalStoreRuntime, ComposerPrimitive, type ThreadMessageLike } from '@assistant-ui/react';
import * as Popover from '@radix-ui/react-popover';
import { ArrowUp, BarChart3, BookOpen, Check, Copy, Download, FileSpreadsheet, Menu, MoreHorizontal, Pencil, RefreshCw, Trash2, Plus, Search, ShieldCheck, Sparkles, Square, Users } from 'lucide-react';
import { Modal } from '@/shared/components/ui/Modal';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';
import { Loader } from './prompt-kit/loader';
import { AssistantMarkdown } from './AssistantMarkdown';
import { streamGemini } from '../services/gemini';
import Skeleton from 'react-loading-skeleton';
import { DEMOS, type DemoChat } from '../demo';

type PreviousTurn = {question:string;answer:string;error?:string};

const discountAnswer = [
  'El módulo de Descuentos te permite crear promociones para tus productos y configurar cuándo se aplican automáticamente a una venta.',
  '1. Crear un descuento\nIngresá a Catálogo → Descuentos y seleccioná Nuevo descuento. Elegí un nombre, el tipo de descuento (porcentaje o monto fijo) y su valor.',
  '2. Definir las condiciones\nSeleccioná los productos o categorías participantes, la fecha de vigencia y, si corresponde, un importe mínimo de compra.',
  '3. Aplicar la promoción\nCuando se registra un pedido que cumple las condiciones, el sistema calcula el descuento y muestra el importe final antes de confirmar la venta.',
  'Por ejemplo, si una hamburguesa cuesta $10.000 y tiene un descuento del 15 %, el cliente pagaría $8.500.',
  '4. Controlar los resultados\nDesde Reportes podrías consultar cuánto se descontó, cuántas ventas utilizaron la promoción y cómo impactó en la facturación.',
  'Esta explicación es una simulación de la interfaz; las reglas reales del módulo todavía no fueron consultadas.'
].join('\n\n');

const action = 'rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange transition-colors duration-200 motion-reduce:transition-none';
const suggestions = [{id:'ventas',icon:BarChart3,label:'Analizar ventas'},{id:'clientes',icon:Users,label:'Conocer clientes'},{id:'auditoria',icon:ShieldCheck,label:'Auditar reportes'},{id:'ayuda',icon:BookOpen,label:'Entender el sistema'}];

function download(chat: DemoChat) {
  const csv = ['Concepto;Valor', ...(chat.rows ?? []).map(row => row.label+';'+row.value)].join('\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF'+csv], {type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a'); link.href=url; link.download='demo-'+chat.id+'.csv'; link.click(); URL.revokeObjectURL(url);
}

function ConversationSkeleton({chat}: {chat: DemoChat}) {
  return <div role="status" aria-label="Cargando conversación" className="assistant-enter mx-auto max-w-2xl space-y-6 py-7">
    <span className="sr-only">Cargando conversación...</span>
    <div aria-hidden="true" className="ml-auto w-[70%] max-w-[90%]"><Skeleton height={44} borderRadius={16}/></div>
    <div aria-hidden="true" className="flex gap-2 sm:gap-3">
      <div className="shrink-0"><Skeleton circle width={20} height={20}/></div>
      <div className="min-w-0 flex-1 space-y-4">
        <Skeleton width="45%" height={12}/>
        <div><Skeleton count={Math.max(2,Math.min(5,Math.ceil(chat.answer.length/100)))} height={13}/><Skeleton width="65%" height={13}/></div>
        {chat.rows&&<div className="divide-y divide-neutral-200 border-y border-neutral-200">{chat.rows.map(row=><div key={row.label} className="flex justify-between gap-4 py-3"><div className="w-[45%]"><Skeleton height={12}/></div><div className="w-[25%]"><Skeleton height={12}/></div></div>)}</div>}
        {chat.bars&&<div><Skeleton width="45%" height={12}/><Skeleton height={112} borderRadius={6}/></div>}
        {chat.report&&<Skeleton height={58} borderRadius={12}/>}
        <Skeleton width="55%" height={11}/>
      </div>
    </div>
  </div>;
}

export function AssistantPage() {
  const [chats,setChats] = useState<(DemoChat & {real?:boolean; error?:string; previous?:PreviousTurn[]})[]>(DEMOS);
  const [selected,setSelected] = useState<string|null>(null);
  const [loadingId,setLoadingId] = useState<string|null>(null);
  const [query,setQuery] = useState('');
  const [sidebar,setSidebar] = useState(true);
  const [copied,setCopied] = useState(false);
  const [run,setRun] = useState<{id:string; phase:'thinking'|'streaming'|'details'; length:number; revealed:number}|null>(null);
  const [mode,setMode] = useState<'demo'|'gemini'>('demo');
  const [liveId,setLiveId] = useState<string|null>(null);
  const controller = useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const running = useRef(false);
  const historyToggle = useRef<HTMLButtonElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const chat = chats.find(item=>item.id===selected);
  const visible = chats.filter(item=>item.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const loadingHistory = loadingId !== null && loadingId === selected;
  useEffect(()=>{
    if(!loadingId)return;
    const timer=window.setTimeout(()=>setLoadingId(null),800);
    return ()=>window.clearTimeout(timer);
  },[loadingId]);
  const activeRun = run?.id === chat?.id ? run : null;
  const live = !!chat && liveId===chat.id;
  const streaming = activeRun?.phase === 'streaming' || (live && !!chat?.answer);
  const showRows = !activeRun || (activeRun.phase === 'details' && activeRun.revealed >= 1);
  const showChart = !activeRun || (activeRun.phase === 'details' && activeRun.revealed >= 2);
  const showReport = !activeRun || (activeRun.phase === 'details' && activeRun.revealed >= 3);
  const answer = activeRun?.phase === 'streaming' ? chat?.answer.slice(0,activeRun.length) : chat?.answer;
  useEffect(() => {
    if (!run) return;
    const target = chats.find(item=>item.id===run.id);
    if (!target) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      if (run.phase==='thinking') {
        if (reduced) {running.current=false;setRun(null);}
        else setRun({...run,phase:'streaming',length:0});
      } else if (run.phase==='streaming') {
        const next=Math.min(target.answer.length,run.length+9);
        if(next>=target.answer.length){
          if(target.rows || target.bars || target.report) setRun({...run,phase:'details',length:next,revealed:0});
          else {running.current=false;setRun(null);}
        } else setRun({...run,length:next});
      } else {
        const stages = [target.rows ? 1 : 0, target.bars ? 2 : 0, target.report ? 3 : 0].filter(stage=>stage>run.revealed);
        if(stages.length) setRun({...run,revealed:stages[0]});
        else {running.current=false;setRun(null);}
      }
    },run.phase==='thinking'?(reduced?0:1050):run.phase==='details'?420:28);
    return ()=>window.clearTimeout(timer);
  },[run,chats]);
  const followOutput = useRef(true);
  useEffect(()=>{
    const area=scrollArea.current;
    if(area && !loadingHistory && followOutput.current && (activeRun || live)) area.scrollTop=area.scrollHeight;
  },[activeRun,loadingHistory,live,chat?.answer]);

  function stop() {
    if(controller.current){controller.current.abort();return;}
    if (!run) return;
    const current=run;
    setChats(items=>items.map(item=>item.id===current.id?{...item,answer:current.phase==='thinking'?'Simulación detenida.':item.answer.slice(0,current.length)+'\n\n[Simulación detenida]',rows:current.revealed>=1?item.rows:undefined,bars:current.revealed>=2?item.bars:undefined,report:current.revealed>=3?item.report:undefined}:item));
    running.current=false;setRun(null);
  }
  function open(id:string|null) {setLoadingId(null);followOutput.current=false;setSelected(id);setCopied(false);scrollArea.current?.scrollTo({top:0});}
  function openHistory(id:string) {
    if(id===selected)return;
    open(id);
    const target=chats.find(item=>item.id===id);
    setMode(target?.real?'gemini':'demo');
    if(run?.id!==id&&liveId!==id)setLoadingId(id);
  }
  function startDemo(template: DemoChat) {
    if(running.current)return;
    const id=crypto.randomUUID();
    running.current=true;
    setRun({id,phase:'thinking',length:0,revealed:0});
    setChats(items=>[{...template,id,group:'Hoy'},...items]);
    open(id);
    followOutput.current=true;
  }
  async function startLive(question:string, replaceIndex?:number) {
    if(running.current||loadingHistory||!question.trim())return;
    
    const existing=chat?.real?chat:null;
    const allTurns=existing?[...(existing.previous??[]),{question:existing.question,answer:existing.answer,error:existing.error}]:[];
    const previous=replaceIndex===undefined?allTurns:allTurns.slice(0,replaceIndex);
    const history=previous.filter(turn=>!turn.error&&turn.answer.trim()).slice(-6).map(turn=>({question:turn.question,answer:turn.answer.slice(0,12000)}));
    const id=existing?.id??crypto.randomUUID();
    const aborter=new AbortController();
    controller.current=aborter;running.current=true;
    setChats(items=>existing?items.map(item=>item.id===id?{...item,previous,question,answer:'',error:undefined}:item):[{id,title:question.slice(0,55),group:'Hoy',question,answer:'',real:true},...items]);
    setLiveId(id);
    if(existing){setCopied(false);}else open(id);
    followOutput.current=true;
    try {
      await streamGemini(question,aborter.signal,text=>setChats(items=>items.map(item=>item.id===id?{...item,answer:item.answer+text}:item)),history);
    }catch(error){
      const message=aborter.signal.aborted?'Respuesta detenida.':error instanceof Error?error.message:'No se pudo generar la respuesta.';
      setChats(items=>items.map(item=>item.id===id?{...item,error:message}:item));
    }finally{controller.current=null;running.current=false;setLiveId(null);}
  }
  const busy=!!run||!!liveId;
  const [dialog,setDialog]=useState<{kind:'edit'|'rename'|'delete'|'send';id?:string;index?:number;original?:string;question?:string}|null>(null);
  const [dialogValue,setDialogValue]=useState('');
  function requestLive(question:string,index?:number) {
    if(busy||loadingHistory||!question.trim())return;
    setDialog({kind:'send',question,index});
  }
  function editTurn(index:number,question:string) {
    if(busy)return;
    setDialogValue(question);setDialog({kind:'edit',index,original:question});
  }
  function renameChat(id:string,title:string) {
    if(busy)return;
    setDialogValue(title);setDialog({kind:'rename',id,original:title});
  }
  function deleteChat(id:string) {
    if(busy)return;
    setDialog({kind:'delete',id});
  }
  function confirmAction() {
    if(!dialog||busy)return;
    const pending=dialog;setDialog(null);
    if(pending.kind==='delete'){
      setChats(items=>items.filter(item=>item.id!==pending.id));
      if(selected===pending.id)open(null);
    }else if(pending.kind==='send'&&pending.question)void startLive(pending.question,pending.index);
  }
  function saveDialog() {
    if(!dialog||busy)return;
    const value=dialogValue.trim();
    if(!value||value===dialog.original)return;
    if(dialog.kind==='rename'){
      setChats(items=>items.map(item=>item.id===dialog.id?{...item,title:value}:item));setDialog(null);
    }else if(dialog.kind==='edit')setDialog({kind:'send',question:value,index:dialog.index});
  }
  function send(text:string) {
    const question=text.trim(); if(!question||question.length>3000||running.current||loadingHistory||dialog)return;
    if(mode==='gemini'){requestLive(question);return;}
    const id=crypto.randomUUID();
    const isDiscount = /descuent|promoci/.test(question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''));
    running.current=true;
    setRun({id,phase:'thinking',length:0,revealed:0});
    setChats(items=>[{id,title:isDiscount?'Cómo funcionan los descuentos':question.slice(0,55),group:'Hoy',question,answer:isDiscount?discountAnswer:'Este mensaje se agregó a la demostración local. El asistente todavía no está conectado a inteligencia artificial ni a los datos de Central Burger. Seleccioná un ejemplo del historial para explorar las respuestas.'},...items]);
    open(id);
  }
  const runtimeMessages: ThreadMessageLike[] = chat ? [...(chat.previous??[]),{question:chat.question,answer:answer??'',error:chat.error}].flatMap((turn,index):ThreadMessageLike[]=>[
    {id:chat.id+'-user-'+index,role:'user',content:[{type:'text',text:turn.question}]},
    {id:chat.id+'-assistant-'+index,role:'assistant',content:[{type:'text',text:turn.answer}]}
  ]) : [];
  const runtime = useExternalStoreRuntime({
    messages:runtimeMessages,
    convertMessage: message => message,
    isRunning:!!activeRun||live,
    isDisabled:loadingHistory||!!dialog,
    isSendDisabled:busy,
    onNew:async message=>{
      const text=message.content.map(part=>part.type==='text'?part.text:'').join('');
      send(text);
    },
    onCancel:async()=>{stop();},
  });
  return <AssistantRuntimeProvider runtime={runtime}><section className="flex min-h-[540px] h-[calc(100dvh-140px)] overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900">
    <div inert={!sidebar} aria-hidden={!sidebar} className={'shrink-0 overflow-hidden transition-[width] duration-200 ease-out motion-reduce:transition-none '+(sidebar?'w-[150px] sm:w-[230px]':'w-0')}><aside className="flex h-full w-[150px] flex-col border-r border-neutral-200 bg-[#fafafa] p-2 sm:w-[230px] sm:p-3">
      <div className="flex items-center justify-between px-1 py-2"><span className="text-sm font-semibold">Historial</span><button className={action} onClick={()=>{setSidebar(false);historyToggle.current?.focus();}} aria-label="Ocultar historial"><Menu size={16}/></button></div>
      <button onClick={()=>open(null)} className="mb-3 flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-left text-sm font-medium transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-central-orange"><Plus size={16}/>Nuevo chat</button>
      <label className="flex items-center gap-2 rounded-lg px-2 py-2 text-neutral-500"><Search size={15}/><input aria-label="Buscar chats" placeholder="Buscar chats" value={query} onChange={e=>setQuery(e.target.value)} className="min-w-0 w-full bg-transparent text-xs outline-none focus-visible:ring-1 focus-visible:ring-central-orange"/></label>
      <nav aria-label="Historial de conversaciones" className="min-h-0 flex-1 overflow-y-auto">
      {['Hoy','Ayer','Últimos 7 días'].map(group=>{const items=visible.filter(item=>item.group===group);return items.length>0&&<div key={group} className="mt-5"><p className="mb-1 px-2 text-[11px] text-neutral-500">{group}</p>{items.map(item=><div key={item.id} className={'group flex items-center gap-0.5 rounded-[8px] transition-colors duration-200 hover:bg-neutral-100 '+(selected===item.id?'bg-neutral-200':'')}><button aria-current={selected===item.id?'true':undefined} onClick={()=>openHistory(item.id)} className={'block min-w-0 flex-1 truncate rounded-lg px-2 py-2 text-left text-xs sm:text-sm hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-central-orange '+(selected===item.id?'bg-neutral-200 font-medium':'')}>{item.title}</button><Popover.Root><Popover.Trigger asChild><button type="button" disabled={busy} aria-label={'Acciones de '+item.title} className="shrink-0 rounded-[6px] p-1.5 text-neutral-500 transition-colors duration-200 hover:bg-neutral-200 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange data-[state=open]:bg-neutral-200 disabled:opacity-40"><MoreHorizontal size={16}/></button></Popover.Trigger><Popover.Portal><Popover.Content side="right" align="start" sideOffset={8} collisionPadding={12} className="lcb-assistant-history-menu z-[120] w-48 rounded-[12px] border border-neutral-200 bg-white p-1.5 text-neutral-900 shadow-lg outline-none"><Popover.Close asChild><button type="button" onClick={()=>renameChat(item.id,item.title)} className="flex w-full items-center gap-3 rounded-[7px] px-3 py-2.5 text-left text-sm font-medium transition-colors duration-200 hover:bg-neutral-100 focus-visible:bg-neutral-100 focus-visible:outline-none"><Pencil size={16} className="shrink-0"/>Renombrar</button></Popover.Close><div className="mx-2 my-1 border-t border-neutral-100"/><Popover.Close asChild><button type="button" onClick={()=>deleteChat(item.id)} className="flex w-full items-center gap-3 rounded-[7px] px-3 py-2.5 text-left text-sm font-medium text-red-600 transition-colors duration-200 hover:bg-red-50 focus-visible:bg-red-50 focus-visible:outline-none"><Trash2 size={16} className="shrink-0"/>Eliminar</button></Popover.Close></Popover.Content></Popover.Portal></Popover.Root></div>)}</div>})}
      {!visible.length&&<p className="p-2 text-xs text-neutral-500">No hay chats.</p>}
      </nav>
      <p className="border-t border-neutral-200 pt-3 text-[11px] text-neutral-500">Historial temporal · Sin persistencia</p>
    </aside></div>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex min-h-14 items-center gap-2 border-b border-neutral-100 px-3 sm:px-5">
        <button ref={historyToggle} className={action} onClick={()=>setSidebar(value=>!value)} aria-expanded={sidebar} aria-label={sidebar?"Ocultar historial":"Mostrar historial"}><Menu size={18}/></button>
        <Sparkles size={18} className="text-central-orange"/><h1 className="min-w-0 truncate text-sm font-semibold">Central Assistant</h1><div className="ml-auto flex gap-1 rounded-lg bg-neutral-100 p-1" role="group" aria-label="Modo del asistente">{(['demo','gemini'] as const).map(value=><button key={value} type="button" disabled={!!run||!!liveId} aria-pressed={mode===value} onClick={()=>{if(value!==mode){open(null);setMode(value);}}} className={'rounded-md px-2 py-1 text-xs transition-colors duration-200 disabled:opacity-50 '+(mode===value?'bg-white shadow-sm font-medium':'text-neutral-500')}>{value==='demo'?'Demo':'Gemini'}</button>)}</div>
      </header>
      <div ref={scrollArea} onScroll={()=>{const area=scrollArea.current;if(area)followOutput.current=area.scrollHeight-area.scrollTop-area.clientHeight<150;}} aria-busy={loadingHistory} className="min-h-0 flex-1 overflow-y-auto px-3 sm:px-8">
        {loadingHistory&&chat?<ConversationSkeleton key={chat.id} chat={chat}/>:!chat?<div key="welcome" className="assistant-enter mx-auto flex min-h-full max-w-xl flex-col justify-center py-8">
          <Sparkles size={34} className="mx-auto mb-5 text-central-orange"/><h2 className="text-center text-xl font-semibold sm:text-3xl">¿En qué trabajamos hoy?</h2><p className="mt-2 text-center text-sm text-neutral-500">Consultá, analizá y entendé tu negocio.</p>
          <div className="mt-8 grid gap-2 sm:grid-cols-2">{suggestions.map(({id,icon:Icon,label})=><button key={id} disabled={!!run||!!liveId} onClick={()=>{const template=DEMOS.find(item=>item.id===id);if(template){if(mode==='gemini')requestLive(template.question);else startDemo(template);}}} className="flex items-center gap-3 rounded-xl disabled:opacity-50 border border-neutral-200 p-3 text-left text-sm transition-colors duration-200 motion-reduce:transition-none hover:border-central-orange/50 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-central-orange"><Icon size={18} className="shrink-0 text-neutral-500"/>{label}</button>)}</div>
        </div>:<article key={chat.id} className="mx-auto max-w-2xl space-y-6 py-7">
          {chat.previous?.map((turn,i)=><div key={i} className="space-y-6"><div className="ml-auto w-fit max-w-[90%] rounded-2xl bg-neutral-100 px-4 py-3 text-sm">{turn.question}<button type="button" disabled={busy} className={action} aria-label="Editar mensaje anterior" onClick={()=>editTurn(i,turn.question)}><Pencil size={14}/></button></div><div className="flex gap-2 sm:gap-3"><Sparkles size={20} className="mt-1 shrink-0 text-central-orange"/><div className="min-w-0 flex-1 space-y-3 text-sm leading-relaxed"><p className="text-xs text-neutral-500">Respuesta de Gemini · Prototipo</p><AssistantMarkdown text={turn.answer}/>{turn.error&&<p className="text-neutral-500">{turn.error}</p>}<button type="button" className={action} aria-label="Copiar respuesta anterior" onClick={()=>void navigator.clipboard.writeText(turn.answer).catch(()=>{})}><Copy size={16}/></button></div></div></div>)}
          <div className="assistant-enter ml-auto w-fit max-w-[90%] rounded-2xl bg-neutral-100 px-4 py-3 text-sm">{chat.question}{chat.real&&<button type="button" disabled={busy} className={action} aria-label="Editar mensaje" onClick={()=>editTurn(chat.previous?.length??0,chat.question)}><Pencil size={14}/></button>}</div>
          <div className="assistant-enter assistant-answer flex gap-2 sm:gap-3"><Sparkles size={20} className="mt-1 shrink-0 text-central-orange"/><div className="min-w-0 flex-1 space-y-4 text-sm leading-relaxed">
            <p className="text-xs text-neutral-500">{chat.real?'Respuesta de Gemini · Prototipo':'Respuesta de demostración · Datos ficticios'}</p>
            {(activeRun?.phase==='thinking'||(live&&!chat.answer))?<div role="status" className="flex items-center gap-2 py-2 text-neutral-500"><span aria-hidden="true" className="lcb-prompt-kit-loader"><Loader variant="dots" size="sm"/></span> {chat.real?'Consultando Gemini…':'Preparando respuesta de ejemplo...'}</div>:<div className="min-w-0"><AssistantMarkdown text={answer??''} streaming={streaming}/>{streaming&&<span aria-hidden="true" className="assistant-cursor ml-0.5 inline-block h-4 w-0.5 align-middle bg-central-orange"/>}</div>}
            {showRows&&chat.rows&&<dl className="assistant-enter divide-y divide-neutral-200 border-y border-neutral-200">{chat.rows.map((row,i)=><div key={row.label} style={{animationDelay:i*100+'ms'}} className="assistant-enter flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-neutral-600">{row.label}</dt><dd className="font-medium tabular-nums">{row.value}</dd></div>)}</dl>}
            {showChart&&chat.bars&&<figure className="assistant-enter"><figcaption className="mb-3 text-xs text-neutral-500">Evolución ilustrativa por período</figcaption><div className="flex h-28 items-end gap-2 border-b border-neutral-200">{chat.bars.map((bar,i)=><div key={i} className="flex h-full flex-1 flex-col justify-end"><div className="assistant-bar rounded-t bg-orange-400/80" style={{height:bar+'%',animationDelay:i*65+'ms'}}/><span className="text-center text-[10px] text-neutral-500">{i+1}</span></div>)}</div></figure>}
            {showReport&&chat.report&&<button onClick={()=>download(chat)} className="assistant-enter flex w-full items-center gap-3 rounded-xl border border-neutral-200 p-3 text-left hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-central-orange"><FileSpreadsheet size={21} className="shrink-0 text-green-700"/><span className="min-w-0 flex-1"><span className="block truncate">Reporte de ejemplo.csv</span><span className="text-xs text-neutral-500">Descargar datos ficticios</span></span><Download size={16}/></button>}
            {chat.error&&<p role="alert" className="rounded-lg bg-neutral-100 p-3 text-sm">{chat.error}</p>}
            {!activeRun&&!live&&<div className="assistant-enter space-y-2"><p className="text-xs text-neutral-500">{chat.real?'Fuente: Gemini, sin acceso a información de negocio.':'Fuente: escenario de prueba local, no consultado en Supabase.'}</p>
            <button className={action} aria-label={copied?'Copiado':'Copiar respuesta'} onClick={async()=>{try{await navigator.clipboard.writeText(chat.answer);setCopied(true);}catch{setCopied(false);}}}>{copied?<Check size={16}/>:<Copy size={16}/>}</button>{chat.real&&<button type="button" disabled={busy} className={action} aria-label={chat.error?'Reintentar respuesta':'Regenerar respuesta'} title={chat.error?'Reintentar':'Regenerar'} onClick={()=>requestLive(chat.question,chat.previous?.length??0)}><RefreshCw size={16}/></button>}</div>}
          </div></div>
        </article>}
      </div>
      <ComposerPrimitive.Root key={selected??"new"} className="mx-auto w-full max-w-2xl px-3 pb-3 pt-2 sm:px-5">
        <div className="rounded-2xl border border-neutral-200 bg-white p-3 shadow-sm transition-colors duration-200 motion-reduce:transition-none focus-within:border-neutral-400">
          <label htmlFor="assistant-draft" className="sr-only">Mensaje para el asistente</label><ComposerPrimitive.Input id="assistant-draft" maxLength={3000} rows={2} placeholder="Preguntá algo sobre tu negocio..." className="w-full resize-none bg-transparent text-sm outline-none"/>
          <div className="flex items-center justify-between"><span className="text-xs text-neutral-500">{mode==='gemini'?'Gemini · Solo pruebas':'Demo · Sin consumo'}</span>{run||liveId?<button type="button" onClick={stop} aria-label="Detener respuesta" className="grid h-9 w-9 place-items-center rounded-full bg-neutral-800 text-white focus-visible:outline-2 focus-visible:outline-central-orange"><Square size={15} fill="currentColor"/></button>:<ComposerPrimitive.Send type="submit" aria-label="Enviar mensaje" className="grid h-9 w-9 place-items-center rounded-full bg-central-orange text-white transition-[opacity,transform] duration-200 motion-reduce:transition-none motion-safe:active:scale-95 hover:opacity-85 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-central-orange"><ArrowUp size={19}/></ComposerPrimitive.Send>}</div>
        </div><p className="mt-2 text-center text-[10px] text-neutral-500">{mode==='gemini'?'Las consultas se envían a Google. Usá únicamente datos ficticios.':'Modo demostración. No se envían mensajes a ningún servicio.'}</p>
      </ComposerPrimitive.Root>
    </div>
    <Modal open={dialog?.kind==='rename'||dialog?.kind==='edit'} title={dialog?.kind==='rename'?'Renombrar conversación':'Editar mensaje'} size="sm" theme="light" onClose={()=>setDialog(null)}>
      <form className="space-y-4" onSubmit={event=>{event.preventDefault();saveDialog();}}>
        <label className="block text-sm font-medium text-neutral-700" htmlFor="assistant-dialog-value">{dialog?.kind==='rename'?'Título':'Mensaje'}</label>
        <textarea id="assistant-dialog-value" autoFocus rows={dialog?.kind==='rename'?2:4} maxLength={dialog?.kind==='rename'?100:3000} value={dialogValue} onChange={event=>setDialogValue(event.target.value)} className="w-full resize-y rounded-lg border border-neutral-200 p-3 text-sm text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange"/>
        {dialog?.kind==='edit'&&<p className="text-xs text-neutral-500">Se regenerará la respuesta desde este punto y se reemplazarán los mensajes posteriores.</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={()=>setDialog(null)} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm hover:bg-neutral-100">Cancelar</button><button type="submit" disabled={busy||!dialogValue.trim()||dialogValue.trim()===dialog?.original} className="rounded-lg bg-central-orange px-4 py-2 text-sm font-medium text-white disabled:opacity-40">{dialog?.kind==='rename'?'Guardar':'Continuar'}</button></div>
      </form>
    </Modal>
    <ConfirmDialog open={dialog?.kind==='delete'||dialog?.kind==='send'} title={dialog?.kind==='delete'?'Eliminar conversación':'Enviar a Gemini'} description={dialog?.kind==='delete'?'Se eliminará esta conversación temporal. Esta acción no se puede deshacer.':'Confirmá que la consulta y su contexto contienen únicamente datos ficticios, sin información personal ni comercial confidencial.'} confirmLabel={dialog?.kind==='delete'?'Eliminar':'Enviar'} tone={dialog?.kind==='delete'?'danger':'default'} theme="light" onConfirm={confirmAction} onCancel={()=>setDialog(null)}/>
    <style jsx global>{`
      .lcb-prompt-kit-loader { --color-primary: #a3a3a3; }
      @keyframes bounce-dots { 0%, 60%, 100% { transform: translateY(0); } 30% { transform: translateY(-5px); } }
      @media (prefers-reduced-motion: reduce) { .lcb-prompt-kit-loader * { animation: none !important; } }
      .lcb-assistant-history-menu[data-state=open] { animation: lcb-assistant-menu-in 200ms ease-out both; transform-origin: var(--radix-popover-content-transform-origin); }
      .lcb-assistant-history-menu[data-state=closed] { animation: lcb-assistant-menu-out 160ms ease-in both; }
      @keyframes lcb-assistant-menu-in { from { opacity:0; transform:translateX(-4px) scale(.98); } to { opacity:1; transform:translateX(0) scale(1); } }
      @keyframes lcb-assistant-menu-out { from { opacity:1; } to { opacity:0; } }
      @media (prefers-reduced-motion: reduce) { .lcb-assistant-history-menu[data-state] { animation:none; } }\n      .assistant-enter { animation: assistant-enter 200ms ease-out both; }\n      .assistant-answer { animation-delay: 80ms; }\n      .assistant-bar { transform-origin: bottom; animation: assistant-bar 350ms ease-out both; }\n      @keyframes assistant-enter { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }\n      @keyframes assistant-bar { from { transform: scaleY(0); } to { transform: scaleY(1); } }\n      .assistant-dot { animation: assistant-pulse 900ms ease-in-out infinite; }\n      .assistant-cursor { animation: assistant-pulse 700ms ease-in-out infinite; }\n      @keyframes assistant-pulse { 0%,100% { opacity:.35; } 50% { opacity:1; } }\n      @media (prefers-reduced-motion: reduce) { .assistant-enter, .assistant-bar, .assistant-dot, .assistant-cursor { animation: none; } section :global(.react-loading-skeleton::after) { animation: none !important; } }\n    `}</style>\n  </section></AssistantRuntimeProvider>;
}

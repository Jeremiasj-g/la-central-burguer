'use client';

import type { AssistantState } from '../hooks/useAssistant';
import { BarChart3, BookOpen, Check, Copy, Download, FileSpreadsheet, Pencil, RefreshCw, ShieldCheck, Sparkles, Users } from 'lucide-react';
import Skeleton from 'react-loading-skeleton';
import { Loader } from './prompt-kit/loader';
import { AssistantSources } from './AssistantSources';
import { AssistantMarkdown } from './AssistantMarkdown';
import { AssistantVisualizations } from './AssistantVisualizations';
import { visualizationsForTurn } from '../visualizations/visualization-session';
import { DEMOS, type DemoChat } from '../demo';
import { action } from './assistantStyles';

const suggestions = [{id:'ventas',icon:BarChart3,label:'Analizar ventas'},{id:'clientes',icon:Users,label:'Conocer clientes'},{id:'auditoria',icon:ShieldCheck,label:'Auditar reportes'},{id:'ayuda',icon:BookOpen,label:'Entender el sistema'}];

function download(chat: DemoChat) {
  const csv = ['Concepto;Valor', ...(chat.rows ?? []).map(row => row.label+';'+row.value)].join('\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF'+csv], {type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a'); link.href=url; link.download='demo-'+chat.id+'.csv'; link.click(); URL.revokeObjectURL(url);
}

function ConversationSkeleton({chat}: {chat?: DemoChat}) {
  return <div role="status" aria-label="Cargando conversación" className="assistant-enter mx-auto max-w-2xl space-y-6 py-7">
    <span className="sr-only">Cargando conversación...</span>
    <div aria-hidden="true" className="ml-auto w-[70%] max-w-[90%]"><Skeleton height={44} borderRadius={16}/></div>
    <div aria-hidden="true" className="flex gap-2 sm:gap-3">
      <div className="shrink-0"><Skeleton circle width={20} height={20}/></div>
      <div className="min-w-0 flex-1 space-y-4">
        <Skeleton width="45%" height={12}/>
        <div><Skeleton count={Math.max(2,Math.min(5,Math.ceil((chat?.answer.length??300)/100)))} height={13}/><Skeleton width="65%" height={13}/></div>
        {chat?.rows&&<div className="divide-y divide-neutral-200 border-y border-neutral-200">{chat.rows.map(row=><div key={row.label} className="flex justify-between gap-4 py-3"><div className="w-[45%]"><Skeleton height={12}/></div><div className="w-[25%]"><Skeleton height={12}/></div></div>)}</div>}
        {chat?.bars&&<div><Skeleton width="45%" height={12}/><Skeleton height={112} borderRadius={6}/></div>}
        {chat?.report&&<Skeleton height={58} borderRadius={12}/>}
        <Skeleton width="55%" height={11}/>
      </div>
    </div>
  </div>;
}

export function AssistantThread({state}: {state:AssistantState}) {
  const {scrollArea,handleScroll,loadingHistory,chat,mode,requestLive,startDemo,busy,editTurn,activeRun,live,answer,streaming,showRows,showChart,showReport,copied,setCopied,openError,actionError,unsaved,saving,retrySave,discardSave,openHistory,selected}=state;
  return (
      <div ref={scrollArea} onScroll={handleScroll} aria-busy={loadingHistory} className="min-h-0 flex-1 overflow-y-auto px-3 sm:px-8">
        {actionError&&!state.dialog&&<div role="alert" className="mx-auto mt-4 max-w-2xl rounded-lg border border-neutral-200 p-3 text-sm text-neutral-700">{actionError}{unsaved&&<div className="mt-2 flex flex-wrap gap-2"><button disabled={saving} onClick={retrySave} className="rounded-lg border border-neutral-200 px-3 py-1.5 hover:bg-neutral-100 disabled:opacity-50">Consultar guardado</button><button disabled={saving} onClick={discardSave} className="rounded-lg px-3 py-1.5 hover:bg-neutral-100 disabled:opacity-50">Descartar copia local</button></div>}</div>}
        {saving&&<p role="status" className="mx-auto mt-2 max-w-2xl text-xs text-neutral-500">Guardando cambios…</p>}
        {loadingHistory?<ConversationSkeleton key={selected} chat={chat}/>:openError?<div role="alert" className="mx-auto max-w-2xl py-8 text-sm text-neutral-600"><p>{openError}</p><button className="mt-3 rounded-lg border border-neutral-200 px-3 py-2 hover:bg-neutral-100" onClick={()=>{if(selected)void openHistory(selected);}}>Volver a intentar</button></div>:!chat?<div key="welcome" className="assistant-enter mx-auto flex min-h-full max-w-xl flex-col justify-center py-8">
          <Sparkles size={34} className="mx-auto mb-5 text-central-orange"/><h2 className="text-center text-xl font-semibold sm:text-3xl">¿En qué trabajamos hoy?</h2><p className="mt-2 text-center text-sm text-neutral-500">Consultá, analizá y entendé tu negocio.</p>
          <div className="mt-8 grid gap-2 sm:grid-cols-2">{suggestions.map(({id,icon:Icon,label})=><button key={id} disabled={busy||!!unsaved} onClick={()=>{const template=DEMOS.find(item=>item.id===id);if(template){if(mode==='gemini')requestLive(template.question);else startDemo(template);}}} className="flex items-center gap-3 rounded-xl disabled:opacity-50 border border-neutral-200 p-3 text-left text-sm transition-colors duration-200 motion-reduce:transition-none hover:border-central-orange/50 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-central-orange"><Icon size={18} className="shrink-0 text-neutral-500"/>{label}</button>)}</div>
        </div>:<article key={chat.id} className="mx-auto max-w-2xl space-y-6 py-7">
          {chat.previous?.map((turn,i)=><div key={turn.assistantMessageId??i} className="space-y-6"><div className="ml-auto w-fit max-w-[90%] rounded-2xl bg-neutral-100 px-4 py-3 text-sm">{turn.question}<button type="button" disabled={busy||!!unsaved||!!chat.archivedAt} className={action} aria-label="Editar mensaje anterior" onClick={()=>editTurn(i,turn.question)}><Pencil size={14}/></button></div><div className="flex gap-2 sm:gap-3"><Sparkles size={20} className="mt-1 shrink-0 text-central-orange"/><div className="min-w-0 flex-1 space-y-3 text-sm leading-relaxed"><p className="text-xs text-neutral-500">{turn.origin==='synthetic-agent'?'Agente de prueba · Datos ficticios':turn.origin==='business'?'Agente de negocio · Gemini y Supabase DEV':turn.origin==='private'?'Consulta privada · Supabase':'Respuesta de Gemini · Prototipo'}</p><AssistantMarkdown text={turn.answer}/><AssistantVisualizations envelope={visualizationsForTurn(state.visualizations,chat.id,turn.assistantMessageId,turn)}/>{(!turn.origin||turn.origin==='synthetic-agent')&&<AssistantSources sources={turn.knowledgeSources}/>}{turn.error&&<p className="text-neutral-500">{turn.error}</p>}<button type="button" className={action} aria-label="Copiar respuesta anterior" onClick={()=>void navigator.clipboard.writeText(turn.answer).catch(()=>{})}><Copy size={16}/></button></div></div></div>)}
          <div className="assistant-enter ml-auto w-fit max-w-[90%] rounded-2xl bg-neutral-100 px-4 py-3 text-sm">{chat.question}{chat.real&&<button type="button" disabled={busy||!!unsaved||!!chat.archivedAt} className={action} aria-label="Editar mensaje" onClick={()=>editTurn(chat.previous?.length??0,chat.question)}><Pencil size={14}/></button>}</div>
          <div className="assistant-enter assistant-answer flex gap-2 sm:gap-3"><Sparkles size={20} className="mt-1 shrink-0 text-central-orange"/><div className="min-w-0 flex-1 space-y-4 text-sm leading-relaxed">
            <p className="text-xs text-neutral-500">{chat.real?(chat.origin==='synthetic-agent'?'Agente de prueba · Datos ficticios':chat.origin==='business'?'Agente de negocio · Gemini y Supabase DEV':chat.origin==='private'?'Consulta privada · Supabase':'Respuesta de Gemini · Prototipo'):'Respuesta de demostración · Datos ficticios'}</p>
            {(activeRun?.phase==='thinking'||(live&&!chat.answer))?<div role="status" className="flex items-center gap-2 py-2 text-neutral-500"><span aria-hidden="true" className="lcb-prompt-kit-loader"><Loader variant="dots" size="sm"/></span> {chat.real?(chat.origin==='business'?'Consultando el negocio…':chat.origin==='private'?'Consultando Supabase…':'Consultando Gemini…'):'Preparando respuesta de ejemplo...'}</div>:<div className="min-w-0"><AssistantMarkdown text={answer??''} streaming={streaming}/>{streaming&&<span aria-hidden="true" className="assistant-cursor ml-0.5 inline-block h-4 w-0.5 align-middle bg-central-orange"/>}</div>}
            {!live&&<AssistantVisualizations envelope={visualizationsForTurn(state.visualizations,chat.id,chat.tailId,chat)}/>}
            {showRows&&chat.rows&&<dl className="assistant-enter divide-y divide-neutral-200 border-y border-neutral-200">{chat.rows.map((row,i)=><div key={row.label} style={{animationDelay:i*100+'ms'}} className="assistant-enter flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-neutral-600">{row.label}</dt><dd className="font-medium tabular-nums">{row.value}</dd></div>)}</dl>}
            {showChart&&chat.bars&&<figure className="assistant-enter"><figcaption className="mb-3 text-xs text-neutral-500">Evolución ilustrativa por período</figcaption><div className="flex h-28 items-end gap-2 border-b border-neutral-200">{chat.bars.map((bar,i)=><div key={i} className="flex h-full flex-1 flex-col justify-end"><div className="assistant-bar rounded-t bg-orange-400/80" style={{height:bar+'%',animationDelay:i*65+'ms'}}/><span className="text-center text-[10px] text-neutral-500">{i+1}</span></div>)}</div></figure>}
            {showReport&&chat.report&&<button onClick={()=>download(chat)} className="assistant-enter flex w-full items-center gap-3 rounded-xl border border-neutral-200 p-3 text-left hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-central-orange"><FileSpreadsheet size={21} className="shrink-0 text-green-700"/><span className="min-w-0 flex-1"><span className="block truncate">Reporte de ejemplo.csv</span><span className="text-xs text-neutral-500">Descargar datos ficticios</span></span><Download size={16}/></button>}
            {chat.error&&<p role="alert" className="rounded-lg bg-neutral-100 p-3 text-sm">{chat.error}</p>}
            {!activeRun&&!live&&<div className="assistant-enter space-y-2">{chat.real&&(!chat.origin||chat.origin==='synthetic-agent')&&<AssistantSources sources={chat.knowledgeSources}/>}<p className="text-xs text-neutral-500">{chat.real?(chat.origin==='synthetic-agent'?'Fuente: escenario ficticio · Sin acceso al negocio real.':chat.origin==='business'?'Procesado con Gemini de pago · Supabase DEV.':chat.origin==='private'?'Procesado en privado · Sin consumo de Gemini.':'Fuente: Gemini, sin acceso a información de negocio.'):'Fuente: escenario de prueba local, no consultado en Supabase.'}</p>
            <button className={action} aria-label={copied?'Copiado':'Copiar respuesta'} onClick={async()=>{try{await navigator.clipboard.writeText(chat.answer);setCopied(true);}catch{setCopied(false);}}}>{copied?<Check size={16}/>:<Copy size={16}/>}</button>{chat.real&&<button type="button" disabled={busy||!!unsaved||!!chat.archivedAt} className={action} aria-label={chat.error?'Reintentar respuesta':'Regenerar respuesta'} title={chat.error?'Reintentar':'Regenerar'} onClick={()=>requestLive(chat.question,chat.previous?.length??0)}><RefreshCw size={16}/></button>}</div>}
          </div></div>
        </article>}
      </div>
  );
}

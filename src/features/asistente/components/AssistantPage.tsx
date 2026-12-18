'use client';

import { useState } from 'react';
import { AssistantPrivateMetrics } from './AssistantPrivateMetrics';
import { AssistantRuntimeProvider } from '@assistant-ui/react';
import { Menu, Sparkles } from 'lucide-react';
import { useAssistant } from '../hooks/useAssistant';
import { useAssistantRuntime } from '../hooks/useAssistantRuntime';
import { AssistantSidebar } from './AssistantSidebar';
import { AssistantThread } from './AssistantThread';
import { AssistantComposer } from './AssistantComposer';
import { AssistantDialogs } from './AssistantDialogs';
import { action } from './assistantStyles';

export function AssistantPage() {
  const state=useAssistant();
  const [privateMode,setPrivateMode]=useState(false);
  const runtime=useAssistantRuntime(state);
  const {historyToggle,sidebar,setSidebar,mode,open,setMode,busy,unsaved}=state;
  return <AssistantRuntimeProvider runtime={runtime}><section className="flex min-h-[540px] h-[calc(100dvh-140px)] overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900">
    {!privateMode&&<AssistantSidebar state={state}/>}
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex min-h-14 items-center gap-2 border-b border-neutral-100 px-3 sm:px-5">
        {!privateMode&&<button ref={historyToggle} className={action} onClick={()=>setSidebar(value=>!value)} aria-expanded={sidebar} aria-label={sidebar?"Ocultar historial":"Mostrar historial"}><Menu size={18}/></button>}
        <Sparkles size={18} className="text-central-orange"/><h1 className="min-w-0 truncate text-sm font-semibold">Central Assistant</h1><div className="ml-auto flex gap-1 rounded-lg bg-neutral-100 p-1" role="group" aria-label="Modo del asistente">{(['demo','gemini'] as const).map(value=><button key={value} type="button" disabled={busy||!!unsaved} aria-pressed={!privateMode&&mode===value} onClick={()=>{setPrivateMode(false);if(value!==mode){open(null);setMode(value);}}} className={'rounded-md px-2 py-1 text-xs transition-colors duration-200 disabled:opacity-50 '+(!privateMode&&mode===value?'bg-white shadow-sm font-medium':'text-neutral-500')}>{value==='demo'?'Demo':'Gemini'}</button>)}{process.env.NODE_ENV==='development'&&<button type="button" disabled={busy||!!unsaved||!!state.dialog} aria-pressed={privateMode} onClick={()=>setPrivateMode(true)} className={'rounded-md px-2 py-1 text-xs disabled:opacity-50 '+(privateMode?'bg-white shadow-sm font-medium':'text-neutral-500')}>Datos reales</button>}</div>
      </header>
      {privateMode?<AssistantPrivateMetrics key={state.historyStore.ownerId??'signed-out'} ownerId={state.historyStore.ownerId}/>:<><AssistantThread state={state}/><AssistantComposer state={state}/></>}
    </div>
    <AssistantDialogs state={state}/>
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

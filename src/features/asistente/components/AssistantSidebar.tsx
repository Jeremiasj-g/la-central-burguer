'use client';

import type { AssistantState } from '../hooks/useAssistant';
import * as Popover from '@radix-ui/react-popover';
import { Menu, MoreHorizontal, Pencil, Trash2, Plus, Search } from 'lucide-react';
import Skeleton from 'react-loading-skeleton';
import { action } from './assistantStyles';

export function AssistantSidebar({state}: {state:AssistantState}) {
  const {sidebar,setSidebar,historyToggle,open,query,setQuery,visible,selected,openHistory,busy,renameChat,deleteChat,historyStore,unsaved}=state;
  const locked=busy||!!unsaved;
  return (
    <div inert={!sidebar} aria-hidden={!sidebar} className={'shrink-0 overflow-hidden transition-[width] duration-200 ease-out motion-reduce:transition-none '+(sidebar?'w-[150px] sm:w-[230px]':'w-0')}><aside className="flex h-full w-[150px] flex-col border-r border-neutral-200 bg-[#fafafa] p-2 sm:w-[230px] sm:p-3">
      <div className="flex items-center justify-between px-1 py-2"><span className="text-sm font-semibold">Historial</span><button className={action} onClick={()=>{setSidebar(false);historyToggle.current?.focus();}} aria-label="Ocultar historial"><Menu size={16}/></button></div>
      <button disabled={locked} onClick={()=>open(null)} className="mb-3 flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-left text-sm font-medium transition-colors duration-200 motion-reduce:transition-none hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-central-orange"><Plus size={16}/>Nuevo chat</button>
      <label className="flex items-center gap-2 rounded-lg px-2 py-2 text-neutral-500"><Search size={15}/><input aria-label="Buscar chats" placeholder="Buscar chats" maxLength={160} value={query} onChange={e=>setQuery(e.target.value)} className="min-w-0 w-full bg-transparent text-xs outline-none focus-visible:ring-1 focus-visible:ring-central-orange"/></label>
      <nav aria-label="Historial de conversaciones" className="min-h-0 flex-1 overflow-y-auto">
      {['Fijados','Hoy','Ayer','Últimos 7 días','Anteriores'].map(group=>{const items=visible.filter(item=>item.group===group);return items.length>0&&<div key={group} className="mt-5"><p className="mb-1 px-2 text-[11px] text-neutral-500">{group}</p>{items.map(item=><div key={item.id} className={'group flex items-center gap-0.5 rounded-[8px] transition-colors duration-200 hover:bg-neutral-100 '+(selected===item.id?'bg-neutral-200':'')}><button aria-current={selected===item.id?'true':undefined} disabled={locked} onClick={()=>void openHistory(item.id)} className={'block min-w-0 flex-1 truncate rounded-lg px-2 py-2 text-left text-xs sm:text-sm hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-central-orange '+(selected===item.id?'bg-neutral-200 font-medium':'')}>{item.title}</button><Popover.Root><Popover.Trigger asChild><button type="button" disabled={locked} aria-label={'Acciones de '+item.title} className="shrink-0 rounded-[6px] p-1.5 text-neutral-500 transition-colors duration-200 hover:bg-neutral-200 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange data-[state=open]:bg-neutral-200 disabled:opacity-40"><MoreHorizontal size={16}/></button></Popover.Trigger><Popover.Portal><Popover.Content side="right" align="start" sideOffset={8} collisionPadding={12} className="lcb-assistant-history-menu z-[120] w-48 rounded-[12px] border border-neutral-200 bg-white p-1.5 text-neutral-900 shadow-lg outline-none"><Popover.Close asChild><button type="button" onClick={()=>renameChat(item.id,item.title)} className="flex w-full items-center gap-3 rounded-[7px] px-3 py-2.5 text-left text-sm font-medium transition-colors duration-200 hover:bg-neutral-100 focus-visible:bg-neutral-100 focus-visible:outline-none"><Pencil size={16} className="shrink-0"/>Renombrar</button></Popover.Close><div className="mx-2 my-1 border-t border-neutral-100"/><Popover.Close asChild><button type="button" onClick={()=>deleteChat(item.id)} className="flex w-full items-center gap-3 rounded-[7px] px-3 py-2.5 text-left text-sm font-medium text-red-600 transition-colors duration-200 hover:bg-red-50 focus-visible:bg-red-50 focus-visible:outline-none"><Trash2 size={16} className="shrink-0"/>Eliminar</button></Popover.Close></Popover.Content></Popover.Portal></Popover.Root></div>)}</div>})}
      {historyStore.loading&&<div role="status" aria-label="Cargando historial" className="space-y-2 px-2 py-3"><Skeleton count={3} height={24} borderRadius={7}/></div>}
      {historyStore.error&&<div role="alert" className="p-2 text-xs text-neutral-600"><p>{historyStore.error}</p><button disabled={locked} className="mt-1 underline focus-visible:outline-2 focus-visible:outline-central-orange" onClick={historyStore.refresh}>Reintentar</button></div>}
      {historyStore.hasMore&&!historyStore.loading&&<button disabled={locked} className="w-full p-2 text-left text-xs text-neutral-600 hover:underline" onClick={historyStore.loadMore}>Cargar más chats</button>}
      {!visible.length&&!historyStore.loading&&!historyStore.error&&<p className="p-2 text-xs text-neutral-500">{query.trim()?'No se encontraron chats.':'No hay chats.'}</p>}
      </nav>
      <p className="border-t border-neutral-200 pt-3 text-[11px] text-neutral-500">{historyStore.ownerId?'Gemini · Historial privado':'Demo · Historial temporal'}</p>
    </aside></div>
  );
}

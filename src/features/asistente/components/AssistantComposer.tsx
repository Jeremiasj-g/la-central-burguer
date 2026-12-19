'use client';

import type { AssistantState } from '../hooks/useAssistant';
import { ComposerPrimitive } from '@assistant-ui/react';
import { ArrowUp, Square } from 'lucide-react';

export function AssistantComposer({state}: {state:AssistantState}) {
  const {selected,mode,run,liveId,stop,chat,busy,changeHistory}=state;
  if(chat?.archivedAt)return <div className="mx-auto w-full max-w-2xl px-3 pb-4 text-center text-xs text-neutral-600">Conversación archivada. <button type="button" disabled={busy} onClick={()=>void changeHistory(chat.id,'restore')} className="ml-1 text-central-ember underline focus-visible:outline-2 focus-visible:outline-central-orange disabled:opacity-50">Restaurar para continuar</button></div>;
  return (
      <ComposerPrimitive.Root key={selected??"new"} className="mx-auto w-full max-w-2xl px-3 pb-3 pt-2 sm:px-5">
        <div className="rounded-2xl border border-neutral-200 bg-white p-3 shadow-sm transition-colors duration-200 motion-reduce:transition-none focus-within:border-neutral-400">
          <label htmlFor="assistant-draft" className="sr-only">Mensaje para el asistente</label><ComposerPrimitive.Input id="assistant-draft" maxLength={3000} rows={2} placeholder="Preguntá algo sobre tu negocio..." className="w-full resize-none bg-transparent text-sm outline-none"/>
          <div className="flex items-center justify-between"><span className="text-xs text-neutral-500">{mode==='gemini'?(state.businessAgent?'Central Assistant · Agente de negocio':chat?.privateOnly?'Central Assistant · Privado':state.syntheticAgent?'Central Assistant · Agente de prueba':'Central Assistant · Gemini y consultas privadas'):'Demo · Sin consumo'}</span>{run||liveId?<button type="button" onClick={stop} aria-label="Detener respuesta" className="grid h-9 w-9 place-items-center rounded-full bg-neutral-800 text-white focus-visible:outline-2 focus-visible:outline-central-orange"><Square size={15} fill="currentColor"/></button>:<ComposerPrimitive.Send type="submit" aria-label="Enviar mensaje" className="grid h-9 w-9 place-items-center rounded-full bg-central-orange text-white transition-[opacity,transform] duration-200 motion-reduce:transition-none motion-safe:active:scale-95 hover:opacity-85 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-central-orange"><ArrowUp size={19}/></ComposerPrimitive.Send>}</div>
        </div><p className="mt-2 text-center text-[10px] text-neutral-500">{mode==='gemini'?(state.businessAgent?'Gemini de pago · Consultas autorizadas a Supabase DEV. No incluyas datos personales.':chat?.privateOnly?'Chat privado: no se envía a Google. Abrí un chat nuevo para preguntas ficticias.':state.syntheticAgent?'Gemini gratuito · Datos exclusivamente ficticios. No ingreses información real.':'Las consultas de ventas reales se resuelven en privado. Para Gemini usá datos ficticios.'):'Modo demostración. No se envían mensajes a ningún servicio.'}</p>
      </ComposerPrimitive.Root>
  );
}

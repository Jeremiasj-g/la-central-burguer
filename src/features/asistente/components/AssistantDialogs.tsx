'use client';

import type { AssistantState } from '../hooks/useAssistant';
import { Modal } from '@/shared/components/ui/Modal';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';

export function AssistantDialogs({state}: {state:AssistantState}) {
  const {dialog,setDialog,dialogValue,setDialogValue,busy,saving,actionError,saveDialog,confirmAction}=state;
  return <>
    <Modal open={dialog?.kind==='rename'||dialog?.kind==='edit'} title={dialog?.kind==='rename'?'Renombrar conversación':'Editar mensaje'} size="sm" theme="light" onClose={()=>{if(!saving)setDialog(null);}}>
      <form className="space-y-4" onSubmit={event=>{event.preventDefault();void saveDialog();}}>
        <label className="block text-sm font-medium text-neutral-700" htmlFor="assistant-dialog-value">{dialog?.kind==='rename'?'Título':'Mensaje'}</label>
        <textarea id="assistant-dialog-value" autoFocus rows={dialog?.kind==='rename'?2:4} maxLength={dialog?.kind==='rename'?160:3000} value={dialogValue} onChange={event=>setDialogValue(event.target.value)} className="w-full resize-y rounded-lg border border-neutral-200 p-3 text-sm text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange"/>
        {dialog?.kind==='edit'&&<p className="text-xs text-neutral-500">Se regenerará la respuesta desde este punto y se reemplazarán los mensajes posteriores.</p>}
        {actionError&&<p role="alert" className="text-xs text-red-600">{actionError}</p>}
        <div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={()=>setDialog(null)} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm hover:bg-neutral-100">Cancelar</button><button type="submit" disabled={busy||!dialogValue.trim()||dialogValue.trim()===dialog?.original} className="rounded-lg bg-central-orange px-4 py-2 text-sm font-medium text-white disabled:opacity-40">{dialog?.kind==='rename'?'Guardar':'Continuar'}</button></div>
      </form>
    </Modal>
    <ConfirmDialog open={dialog?.kind==='delete'||dialog?.kind==='send'||dialog?.kind==='discard'}
      title={dialog?.kind==='delete'?'Eliminar conversación':dialog?.kind==='discard'?'Descartar copia local':'Enviar a Gemini'}
      description={dialog?.kind==='delete'?(actionError??'Se eliminará esta conversación, sus mensajes y sus métricas. Esta acción no se puede deshacer.'):dialog?.kind==='discard'?'Se descartará la respuesta local que no se pudo confirmar. Si el guardado llegó a completarse, podrás recuperarla desde el historial.':state.businessAgent?'Gemini de pago procesará la consulta, resultados comerciales necesarios y el contexto de turnos anteriores del agente. No incluyas datos personales, contactos ni secretos. Los nombres del ranking se adjuntan localmente.':state.syntheticAgent?'Vas a consultar un negocio ficticio con Gemini gratuito. Confirmá que no incluiste datos reales, personales ni comerciales confidenciales.':'Confirmá que la consulta y su contexto contienen únicamente datos ficticios, sin información personal ni comercial confidencial.'}
      confirmLabel={dialog?.kind==='delete'?'Eliminar':dialog?.kind==='discard'?'Descartar':'Enviar'}
      tone={dialog?.kind==='send'?'default':'danger'} theme="light" isLoading={saving}
      onConfirm={confirmAction} onCancel={()=>{if(!saving)setDialog(null);}}/>
  </>;
}

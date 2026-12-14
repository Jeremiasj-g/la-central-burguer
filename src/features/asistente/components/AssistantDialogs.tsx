'use client';

import type { AssistantState } from '../hooks/useAssistant';
import { Modal } from '@/shared/components/ui/Modal';
import { ConfirmDialog } from '@/shared/components/ui/ConfirmDialog';

export function AssistantDialogs({state}: {state:AssistantState}) {
  const {dialog,setDialog,dialogValue,setDialogValue,busy,saveDialog,confirmAction}=state;
  return <>
    <Modal open={dialog?.kind==='rename'||dialog?.kind==='edit'} title={dialog?.kind==='rename'?'Renombrar conversación':'Editar mensaje'} size="sm" theme="light" onClose={()=>setDialog(null)}>
      <form className="space-y-4" onSubmit={event=>{event.preventDefault();saveDialog();}}>
        <label className="block text-sm font-medium text-neutral-700" htmlFor="assistant-dialog-value">{dialog?.kind==='rename'?'Título':'Mensaje'}</label>
        <textarea id="assistant-dialog-value" autoFocus rows={dialog?.kind==='rename'?2:4} maxLength={dialog?.kind==='rename'?100:3000} value={dialogValue} onChange={event=>setDialogValue(event.target.value)} className="w-full resize-y rounded-lg border border-neutral-200 p-3 text-sm text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange"/>
        {dialog?.kind==='edit'&&<p className="text-xs text-neutral-500">Se regenerará la respuesta desde este punto y se reemplazarán los mensajes posteriores.</p>}
        <div className="flex justify-end gap-2"><button type="button" onClick={()=>setDialog(null)} className="rounded-lg border border-neutral-200 px-4 py-2 text-sm hover:bg-neutral-100">Cancelar</button><button type="submit" disabled={busy||!dialogValue.trim()||dialogValue.trim()===dialog?.original} className="rounded-lg bg-central-orange px-4 py-2 text-sm font-medium text-white disabled:opacity-40">{dialog?.kind==='rename'?'Guardar':'Continuar'}</button></div>
      </form>
    </Modal>
    <ConfirmDialog open={dialog?.kind==='delete'||dialog?.kind==='send'} title={dialog?.kind==='delete'?'Eliminar conversación':'Enviar a Gemini'} description={dialog?.kind==='delete'?'Se eliminará esta conversación temporal. Esta acción no se puede deshacer.':'Confirmá que la consulta y su contexto contienen únicamente datos ficticios, sin información personal ni comercial confidencial.'} confirmLabel={dialog?.kind==='delete'?'Eliminar':'Enviar'} tone={dialog?.kind==='delete'?'danger':'default'} theme="light" onConfirm={confirmAction} onCancel={()=>setDialog(null)}/>
  </>;
}

'use client';

import { useExternalStoreRuntime, type ThreadMessageLike } from '@assistant-ui/react';
import type { AssistantState } from './useAssistant';

export function useAssistantRuntime(state: AssistantState) {
  const {chat,answer,activeRun,live,loadingHistory,dialog,busy,unsaved,openError,send,stop}=state;
  const runtimeMessages: ThreadMessageLike[] = chat ? [...(chat.previous??[]),{question:chat.question,answer:answer??'',error:chat.error}].flatMap((turn,index):ThreadMessageLike[]=>[
    {id:chat.id+'-user-'+index,role:'user',content:[{type:'text',text:turn.question}]},
    {id:chat.id+'-assistant-'+index,role:'assistant',content:[{type:'text',text:turn.answer}]}
  ]) : [];
  const runtime = useExternalStoreRuntime({
    messages:runtimeMessages,
    convertMessage: message => message,
    isRunning:!!activeRun||live,
    isDisabled:loadingHistory||!!dialog||!!openError||!!chat?.archivedAt,
    isSendDisabled:busy||!!unsaved||!!openError||!!chat?.archivedAt,
    onNew:async message=>{
      const text=message.content.map(part=>part.type==='text'?part.text:'').join('');
      send(text);
    },
    onCancel:async()=>{stop();},
  });
  return runtime;
}

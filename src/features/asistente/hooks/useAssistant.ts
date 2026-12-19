'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { isPrivateQuestion } from '../private/private-metrics.schema';
import { GeminiRequestError, streamGemini } from '../services/gemini';
import { DEMOS, type DemoChat } from '../demo';
import type { AssistantChat, BeginTurnInput } from '../types/assistant.types';
import { conversationGroup } from '../mappers/assistant.mapper';
import { loadConversation, manageConversation, type HistoryAction } from '../services/assistant-conversations.service';
import { reconcileVisualizations, type VisualizationSession } from '../visualizations/visualization-session';
import type { VisualizationEnvelope } from '../visualizations/visualization.schema';
import { useConversationHistory } from './useConversationHistory';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';

const discountAnswer = [
  'El módulo de Descuentos te permite crear promociones para tus productos y configurar cuándo se aplican automáticamente a una venta.',
  '1. Crear un descuento\nIngresá a Catálogo → Descuentos y seleccioná Nuevo descuento. Elegí un nombre, el tipo de descuento (porcentaje o monto fijo) y su valor.',
  '2. Definir las condiciones\nSeleccioná los productos o categorías participantes, la fecha de vigencia y, si corresponde, un importe mínimo de compra.',
  '3. Aplicar la promoción\nCuando se registra un pedido que cumple las condiciones, el sistema calcula el descuento y muestra el importe final antes de confirmar la venta.',
  'Por ejemplo, si una hamburguesa cuesta $10.000 y tiene un descuento del 15 %, el cliente pagaría $8.500.',
  '4. Controlar los resultados\nDesde Reportes podrías consultar cuánto se descontó, cuántas ventas utilizaron la promoción y cómo impactó en la facturación.',
  'Esta explicación es una simulación de la interfaz; las reglas reales del módulo todavía no fueron consultadas.'
].join('\n\n');

export function useAssistant() {
  const [chats,setChats] = useState<AssistantChat[]>(DEMOS);
  const [visualizations,setVisualizations]=useState<VisualizationSession>({});
  const [openError,setOpenError]=useState<string|null>(null);
  const [actionError,setActionError]=useState<string|null>(null);
  const [saving,setSaving]=useState(false);
  const [unsaved,setUnsaved]=useState<{owner:string;turn:BeginTurnInput}|null>(null);
  const loadController=useRef<AbortController|null>(null);
  const mutation=useRef(false);
  const [selected,setSelected] = useState<string|null>(null);
  const [loadingId,setLoadingId] = useState<string|null>(null);
  const [sidebar,setSidebar] = useState(true);
  const [copied,setCopied] = useState(false);
  const [run,setRun] = useState<{id:string; phase:'thinking'|'streaming'|'details'; length:number; revealed:number}|null>(null);
  const [businessAgent,setBusinessAgent]=useState(false);
  const [syntheticAgent,setSyntheticAgent]=useState(false);
  useEffect(()=>{
    const aborter=new AbortController();
    fetch('/api/assistant/chat',{signal:aborter.signal,cache:'no-store'}).then(r=>r.ok?r.json():null)
      .then(data=>{if(!aborter.signal.aborted){setBusinessAgent(data?.businessAgent===true);setSyntheticAgent(data?.syntheticAgent===true);}}).catch(()=>{});
    return ()=>aborter.abort();
  },[]);
  const [mode,setMode] = useState<'demo'|'gemini'>('demo');
  const [liveId,setLiveId] = useState<string|null>(null);
  const controller = useRef<AbortController|null>(null);
  useEffect(()=>()=>{controller.current?.abort();loadController.current?.abort();},[]);
  const [dialog,setDialog]=useState<{kind:'edit'|'rename'|'delete'|'send'|'discard';id?:string;index?:number;original?:string;question?:string}|null>(null);
  const [dialogValue,setDialogValue]=useState('');
  const clearPrivateHistory=useCallback(()=>{
    controller.current?.abort();loadController.current?.abort();
    setChats(items=>items.filter(item=>!item.real));setVisualizations({});
    setSelected(null);setLoadingId(null);setLiveId(null);setUnsaved(null);setActionError(null);setOpenError(null);setDialog(null);
  },[]);
  const historyStore=useConversationHistory(clearPrivateHistory);
  const {query,setQuery}=historyStore;
  const running = useRef(false);
  const historyToggle = useRef<HTMLButtonElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const chat = chats.find(item=>item.id===selected);
  const localItems=chats.filter(item=>!item.real||((item.id===liveId||item.id===unsaved?.turn.conversationId||(saving&&item.id===selected))&&!historyStore.items.some(stored=>stored.id===item.id)));
  const normalizeSearch=(value:string)=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const visible=[...historyStore.items.map(item=>({id:item.id,title:item.title,group:item.pinned&&!historyStore.archived?'Fijados':conversationGroup(item.updatedAt),real:true,pinned:item.pinned,archivedAt:item.archivedAt})),
    ...(!historyStore.archived?localItems.filter(item=>normalizeSearch(item.title).includes(normalizeSearch(query.trim()))):[]).map(item=>({...item,pinned:false,archivedAt:null}))];
  const loadingHistory = loadingId !== null && loadingId === selected;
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
    if(area && !loadingHistory && followOutput.current && (activeRun || live || !!chat?.tailId)) area.scrollTop=area.scrollHeight;
  },[activeRun,loadingHistory,live,chat?.answer,chat?.tailId,visualizations]);

  function handleScroll(){const area=scrollArea.current;if(area)followOutput.current=area.scrollHeight-area.scrollTop-area.clientHeight<150;}
  function stop() {
    if(controller.current){controller.current.abort();return;}
    if (!run) return;
    const current=run;
    setChats(items=>items.map(item=>item.id===current.id?{...item,answer:current.phase==='thinking'?'Simulación detenida.':item.answer.slice(0,current.length)+'\n\n[Simulación detenida]',rows:current.revealed>=1?item.rows:undefined,bars:current.revealed>=2?item.bars:undefined,report:current.revealed>=3?item.report:undefined}:item));
    running.current=false;setRun(null);
  }
  function open(id:string|null) {
    loadController.current?.abort();loadController.current=null;
    setLoadingId(null);setOpenError(null);setActionError(null);followOutput.current=false;
    setSelected(id);setCopied(false);setVisualizations({});scrollArea.current?.scrollTo({top:0});
  }
  function switchHistory(archived:boolean){
    if(running.current||mutation.current||unsaved)return;
    if(archived!==historyStore.archived){open(null);historyStore.setArchived(archived);}
  }
  function newChat(){switchHistory(false);open(null);}
  async function openHistory(id:string) {
    if(running.current||mutation.current||unsaved)return;
    const summary=historyStore.items.find(item=>item.id===id);
    const target=chats.find(item=>item.id===id);
    const real=!!summary||!!target?.real||(selected===id&&!!openError);
    if(!target&&!real)return;
    open(id);
    setMode(real?'gemini':'demo');
    if(!real)return;
    const owner=historyStore.ownerId;
    if(!owner){setOpenError('Iniciá sesión nuevamente.');return;}
    const aborter=new AbortController();loadController.current=aborter;setLoadingId(id);
    // No mostrar una copia vieja si la lectura falla.
    setChats(items=>items.filter(item=>item.id!==id));
    try{
      const loaded=await loadConversation(owner,id,aborter.signal);
      if(!aborter.signal.aborted&&historyStore.ownerRef.current===owner)
        setChats(items=>[loaded,...items.filter(item=>item.id!==id)]);
    }catch(error){
      if(!aborter.signal.aborted)setOpenError(error instanceof Error?error.message:'No se pudo abrir la conversación.');
    }finally{if(loadController.current===aborter){loadController.current=null;setLoadingId(null);}}
  }
  function startDemo(template: DemoChat) {
    if(running.current)return;
    if(historyStore.archived)historyStore.setArchived(false);
    const id=crypto.randomUUID();
    running.current=true;
    setRun({id,phase:'thinking',length:0,revealed:0});
    setChats(items=>[{...template,id,group:'Hoy'},...items]);
    open(id);
    followOutput.current=true;
  }
  async function reconcileTurn(owner:string,turn:BeginTurnInput,received?:{answer:string;envelope:VisualizationEnvelope}) {
    setSaving(true);mutation.current=true;
    try {
      let loaded=await loadConversation(owner,turn.conversationId,AbortSignal.timeout(10000));
      if(loaded.pending&&loaded.tailId===turn.assistantMessageId){
        await new Promise(resolve=>setTimeout(resolve,500));
        if(historyStore.ownerRef.current!==owner)return;
        loaded=await loadConversation(owner,turn.conversationId,AbortSignal.timeout(10000));
      }
      if(historyStore.ownerRef.current!==owner)return;
      if(loaded.tailId!==turn.assistantMessageId||loaded.pending)throw new Error('Todavía no se confirmó el turno. Volvé a consultar el historial.');
      setChats(items=>[loaded,...items.filter(item=>item.id!==loaded.id)]);
      setVisualizations(current=>reconcileVisualizations(current,loaded,turn,received));
      setUnsaved(null);setActionError(null);
    }catch(error){
      if(historyStore.ownerRef.current===owner){
        setUnsaved({owner,turn});
        setActionError(error instanceof Error?error.message:'No se pudo confirmar el guardado.');
      }
    }finally{mutation.current=false;setSaving(false);if(historyStore.ownerRef.current===owner)historyStore.refresh();}
  }
  async function startLive(question:string, replaceIndex?:number) {
    if(running.current||mutation.current||unsaved||loadingHistory||openError||chat?.archivedAt||!question.trim())return;
    const owner=historyStore.ownerId;
    if(!owner){setActionError('El historial de Gemini requiere una sesión de desarrollo activa.');return;}
    if(historyStore.archived)historyStore.setArchived(false);
    const existing=chat?.real?chat:null;
    if(existing&&!existing.tailId){setActionError('Volvé a abrir la conversación antes de continuar.');return;}
    const allTurns=existing?[...(existing.previous??[]),{assistantMessageId:existing.tailId,question:existing.question,answer:existing.answer,error:existing.error,knowledgeSources:existing.knowledgeSources,origin:existing.origin}]:[];
    const previous=replaceIndex===undefined?allTurns:allTurns.slice(0,replaceIndex);
    const useSyntheticAgent=syntheticAgent&&!businessAgent&&!existing?.privateOnly;
    const privateRequest=businessAgent||!!existing?.privateOnly||(!useSyntheticAgent&&isPrivateQuestion(question));
    const id=existing?.id??crypto.randomUUID();
    const userMessageId=crypto.randomUUID(),assistantMessageId=crypto.randomUUID();
    const aborter=new AbortController();
    controller.current=aborter;running.current=true;setActionError(null);
    setChats(items=>existing?items.map(item=>item.id===id?{...item,previous,question,answer:'',tailId:undefined,error:undefined,knowledgeSources:undefined,privateOnly:privateRequest,origin:businessAgent?'business':privateRequest?'private':useSyntheticAgent?'synthetic-agent':undefined}:item):[{id,title:question.slice(0,55),group:'Hoy',question,answer:'',real:true,privateOnly:privateRequest,origin:businessAgent?'business':privateRequest?'private':useSyntheticAgent?'synthetic-agent':undefined},...items]);
    setLiveId(id);
    if(existing){setCopied(false);}else open(id);
    followOutput.current=true;
    const turn:BeginTurnInput={conversationId:id,userMessageId,assistantMessageId,expectedTail:existing?.tailId??null,position:previous.length*2,question};
    let fullAnswer='',rejected=false;
    let received:{answer:string;envelope:VisualizationEnvelope}|undefined;
    try {
      const envelope=await streamGemini(turn,aborter.signal,text=>{
        fullAnswer+=text;
        if(historyStore.ownerRef.current===owner)setChats(items=>items.map(item=>item.id===id?{...item,answer:fullAnswer}:item));
      },owner,privateRequest,businessAgent,useSyntheticAgent);
      if(envelope&&!aborter.signal.aborted&&historyStore.ownerRef.current===owner)received={answer:fullAnswer,envelope};
    }catch(error){
      rejected=error instanceof GeminiRequestError;
      const message=aborter.signal.aborted?'Respuesta detenida.':error instanceof Error?error.message:'No se pudo generar la respuesta.';
      if(historyStore.ownerRef.current===owner){
        if(rejected){
          setChats(items=>existing?[existing,...items.filter(item=>item.id!==id)]:items.filter(item=>item.id!==id));
          if(!existing)open(null);
          setActionError(message);
        }else setChats(items=>items.map(item=>item.id===id?{...item,error:message}:item));
      }
    }finally{
      controller.current=null;setLiveId(null);
      if(historyStore.ownerRef.current===owner&&!rejected)await reconcileTurn(owner,turn,received);
      running.current=false;
    }
  }
  useAdminUnsavedChanges(!!unsaved||saving||!!liveId||((dialog?.kind==='edit'||dialog?.kind==='rename')&&dialogValue.trim()!==dialog.original));
  function retrySave(){if(unsaved&&!mutation.current&&historyStore.ownerRef.current===unsaved.owner)void reconcileTurn(unsaved.owner,unsaved.turn);}
  const busy=!!run||!!liveId||saving;
  function requestLive(question:string,index?:number) {
    if(busy||unsaved||loadingHistory||openError||chat?.archivedAt||!question.trim())return;
    if(!businessAgent&&(chat?.privateOnly||(!syntheticAgent&&isPrivateQuestion(question)))){void startLive(question,index);return;}
    setDialog({kind:'send',question,index});
  }
  function editTurn(index:number,question:string) {
    if(busy||unsaved||chat?.archivedAt)return;
    setActionError(null);setDialogValue(question);setDialog({kind:'edit',index,original:question});
  }
  function renameChat(id:string,title:string) {
    if(busy||unsaved)return;
    setActionError(null);setDialogValue(title);setDialog({kind:'rename',id,original:title});
  }
  function deleteChat(id:string) {
    if(busy||unsaved)return;
    setActionError(null);setDialog({kind:'delete',id});
  }
  async function changeHistory(id:string,action:HistoryAction,title?:string):Promise<boolean>{
    if(running.current||mutation.current||unsaved)return false;
    const owner=historyStore.ownerId;if(!owner)return false;
    mutation.current=true;setSaving(true);setActionError(null);
    try{
      await manageConversation(owner,id,action,title);
      if(historyStore.ownerRef.current!==owner)return false;
      if(action==='archive'||action==='restore'||action==='delete'){
        setChats(items=>items.filter(item=>item.id!==id));
        if(selected===id)open(null);
      }
      historyStore.refresh();return true;
    }catch(error){if(historyStore.ownerRef.current===owner)setActionError(error instanceof Error?error.message:'No se pudo modificar la conversación.');return false;}
    finally{mutation.current=false;setSaving(false);}
  }
  function discardSave(){if(unsaved&&!busy)setDialog({kind:'discard'});}
  async function confirmAction() {
    if(!dialog||busy||mutation.current)return;
    const pending=dialog;
    if(pending.kind==='discard'&&unsaved){
      const id=unsaved.turn.conversationId;
      setUnsaved(null);setDialog(null);setChats(items=>items.filter(item=>item.id!==id));open(null);historyStore.refresh();return;
    }
    if(pending.kind==='delete'&&pending.id){
      const stored=historyStore.items.some(item=>item.id===pending.id)||chats.some(item=>item.id===pending.id&&item.real);
      if(stored&&!await changeHistory(pending.id,'delete'))return;
      setChats(items=>items.filter(item=>item.id!==pending.id));
      if(selected===pending.id)open(null);
      setDialog(null);
    }else if(pending.kind==='send'&&pending.question){setDialog(null);void startLive(pending.question,pending.index);}
  }
  async function saveDialog() {
    if(!dialog||busy||mutation.current)return;
    const value=dialogValue.trim();
    if(!value||value===dialog.original)return;
    const pending=dialog;
    if(pending.kind==='rename'&&pending.id){
      const stored=historyStore.items.some(item=>item.id===pending.id)||chats.some(item=>item.id===pending.id&&item.real);
      if(stored&&!await changeHistory(pending.id,'rename',value))return;
      setChats(items=>items.map(item=>item.id===pending.id?{...item,title:value}:item));setDialog(null);
    }else if(pending.kind==='edit'){if(!businessAgent&&(chat?.privateOnly||(!syntheticAgent&&isPrivateQuestion(value)))){setDialog(null);void startLive(value,pending.index);}else setDialog({kind:'send',question:value,index:pending.index});}
  }
  function send(text:string) {
    const question=text.trim(); if(!question||question.length>3000||running.current||mutation.current||unsaved||loadingHistory||openError||chat?.archivedAt||dialog)return;
    if(mode==='gemini'){requestLive(question);return;}
    if(historyStore.archived)historyStore.setArchived(false);
    const id=crypto.randomUUID();
    const isDiscount = /descuent|promoci/.test(question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''));
    running.current=true;
    setRun({id,phase:'thinking',length:0,revealed:0});
    setChats(items=>[{id,title:isDiscount?'Cómo funcionan los descuentos':question.slice(0,55),group:'Hoy',question,answer:isDiscount?discountAnswer:'Este mensaje se agregó a la demostración local. El asistente todavía no está conectado a inteligencia artificial ni a los datos de Central Burger. Seleccioná un ejemplo del historial para explorar las respuestas.'},...items]);
    open(id);
  }
  return {businessAgent,syntheticAgent,visualizations,historyStore, openError, actionError, saving, unsaved, retrySave, discardSave, chat, selected, query, setQuery, sidebar, setSidebar, copied, setCopied, run, mode, setMode, liveId, historyToggle, scrollArea, visible, loadingHistory, activeRun, live, streaming, showRows, showChart, showReport, answer, handleScroll, busy, dialog, setDialog, dialogValue, setDialogValue, stop, open, newChat, switchHistory, changeHistory, openHistory, startDemo, requestLive, editTurn, renameChat, deleteChat, confirmAction, saveDialog, send};
}
export type AssistantState = ReturnType<typeof useAssistant>;

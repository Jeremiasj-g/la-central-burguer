'use client';

import { useEffect, useRef, useState } from 'react';
import { streamGemini } from '../services/gemini';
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

export function useAssistant() {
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
  return {chat, selected, query, setQuery, sidebar, setSidebar, copied, setCopied, run, mode, setMode, liveId, historyToggle, scrollArea, visible, loadingHistory, activeRun, live, streaming, showRows, showChart, showReport, answer, followOutput, busy, dialog, setDialog, dialogValue, setDialogValue, stop, open, openHistory, startDemo, requestLive, editTurn, renameChat, deleteChat, confirmAction, saveDialog, send};
}
export type AssistantState = ReturnType<typeof useAssistant>;

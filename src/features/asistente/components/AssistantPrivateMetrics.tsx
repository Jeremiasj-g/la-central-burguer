'use client';

import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { businessToday, parsePrivateQuestion, privateMetricsResultSchema, type PrivateMetricsResult } from '../private/private-metrics.schema';
import Skeleton from 'react-loading-skeleton';

const money=new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'});
const number=new Intl.NumberFormat('es-AR');
export function AssistantPrivateMetrics({ownerId}:{ownerId:string|null}){
  const today=businessToday(), start=today.slice(0,7)+'-01';
  const examples=[`Resumen de ventas del ${start} al ${today}`,`Top 10 clientes por facturación del ${start} al ${today}`,`Top 10 clientes por pedidos del ${start} al ${today}`];
  const [question,setQuestion]=useState('');
  const [result,setResult]=useState<PrivateMetricsResult|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [loading,setLoading]=useState(false);
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>{request.current?.abort();},[]);
  async function submit(){
    if(request.current||!ownerId)return;
    setResult(null);setError(null);
    const parsed=parsePrivateQuestion(question);
    if(!parsed){setError('Usá uno de los formatos indicados con fechas válidas, hasta hoy y máximo 366 días. El ranking admite entre 1 y 20 clientes.');return;}
    const controller=new AbortController();request.current=controller;setLoading(true);
    try{
      const {data:{session}}=await getSupabaseBrowserClient().auth.getSession();
      if(!session||session.user.id!==ownerId)throw new Error('Iniciá sesión nuevamente.');
      const response=await fetch('/api/assistant/private-metrics',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},
        body:JSON.stringify(parsed),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),cache:'no-store'});
      const body:unknown=await response.json();
      if(!response.ok)throw new Error(body&&typeof body==='object'&&'error' in body&&typeof body.error==='string'?body.error:'No se pudo consultar el reporte.');
      const validated=privateMetricsResultSchema.safeParse(body);
      if(!validated.success)throw new Error('No se pudo verificar el resultado.');
      if(!controller.signal.aborted)setResult(validated.data);
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'No se pudo consultar el reporte privado.');}
    finally{if(request.current===controller){request.current=null;if(!controller.signal.aborted)setLoading(false);}}
  }
  return <div className="min-h-0 flex-1 overflow-y-auto px-3 sm:px-8"><div className="mx-auto max-w-2xl space-y-5 py-7">
    <div className="flex items-center gap-2"><ShieldCheck size={21} className="text-green-700"/><h2 className="text-lg font-semibold">Consultas privadas</h2></div>
    <p className="text-sm text-neutral-600">Datos de Supabase DEV. No se envían a Gemini ni se guardan en el historial del chat. Sólo se admiten los siguientes formatos.</p>
    <div className="flex flex-col gap-2">{examples.map(example=><button key={example} type="button" disabled={loading} onClick={()=>{setQuestion(example);setResult(null);setError(null);}} className="rounded-lg border border-neutral-200 px-3 py-2 text-left text-xs text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-central-orange disabled:opacity-50">{example}</button>)}</div>
    <form onSubmit={event=>{event.preventDefault();void submit();}} className="space-y-2">
      <label htmlFor="private-question" className="block text-sm font-medium">Consulta</label>
      <textarea id="private-question" value={question} onChange={event=>{setQuestion(event.target.value);setResult(null);setError(null);}} disabled={loading} maxLength={180} rows={2} placeholder={examples[0]} className="w-full resize-none rounded-xl border border-neutral-200 p-3 text-sm outline-none focus-visible:border-central-orange"/>
      <button type="submit" disabled={loading||!ownerId||!question.trim()} className="rounded-lg bg-central-orange px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-central-orange">{loading?'Consultando…':'Consultar'}</button>
    </form>
    {!ownerId&&<p className="text-sm text-neutral-600">Iniciá sesión como administrador de desarrollo.</p>}
    {error&&<p role="alert" className="rounded-lg bg-neutral-100 p-3 text-sm">{error}</p>}
    {loading&&<div role="status" aria-label="Cargando reporte"><Skeleton height={36}/><Skeleton count={3} height={28}/></div>}
    {result&&<section className="space-y-3 rounded-xl border border-neutral-200 p-4" aria-label="Resultado privado">
      <h3 className="font-semibold">{result.kind==='summary'?'Resumen de ventas':'Ranking de clientes'}</h3>
      <p className="text-xs text-neutral-500">{result.from} al {result.to} · ARS</p>
      {result.kind==='summary'?<dl className="divide-y divide-neutral-100">{[
        ['Facturación bruta',money.format(result.grossAmountArs)],['Pedidos no cancelados',number.format(result.validOrders)],['Pedidos cancelados',number.format(result.cancelledOrders)],['Clientes vinculados',number.format(result.linkedCustomers)]
      ].map(([label,value])=><div key={label} className="flex justify-between gap-3 py-2 text-sm"><dt>{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>)}</dl>:
      result.rows.length===0?<p className="text-sm text-neutral-600">No hay clientes vinculados con pedidos no cancelados en este período.</p>:<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-neutral-200 text-left text-xs text-neutral-600"><th className="p-2">Cliente</th><th className="p-2 text-right">Facturación</th><th className="p-2 text-right">Pedidos</th></tr></thead><tbody>{result.rows.map((row,index)=><tr key={index} className="border-b border-neutral-100"><td className="break-words p-2">{row.customer}</td><td className="whitespace-nowrap p-2 text-right tabular-nums">{money.format(row.amountArs)}</td><td className="p-2 text-right tabular-nums">{number.format(row.orderCount)}</td></tr>)}</tbody></table></div>}
      <p className="text-xs text-neutral-500">Pedidos sin cliente vinculado: {number.format(result.unlinkedOrders)}. No integran el ranking.</p>
      {result.kind==='ranking'&&<p className="text-xs text-neutral-500">Clientes coincidentes: {number.format(result.matchingCustomers)} · Orden por {result.metric==='amount'?'facturación':'pedidos'}.</p>}
      <p className="border-t border-neutral-100 pt-3 text-xs text-neutral-600">Fuente: Supabase · orders-v1. Facturación bruta de pedidos no cancelados por fecha de creación, incluye envío; no equivale a dinero cobrado ni a ganancia neta.</p>
    </section>}
  </div></div>;
}

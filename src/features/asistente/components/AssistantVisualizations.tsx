'use client';

import { Component, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { formatCurrency } from '@/shared/utils/format.utils';
import { AssistantResultTable } from './AssistantResultTable';
import { AssistantResultExport } from './AssistantResultExport';
import { orderCriteria,tableForPart,type Metric } from '../visualizations/visualization-table';
import type { VisualizationEnvelope, VisualizationPart } from '../visualizations/visualization.schema';
import { viewForPart, type ChartView, type VisualizationView } from '../visualizations/visualization-view';

const Chart=dynamic(()=>import('./AssistantChart'),{ssr:false,loading:()=><div role="status" className="flex h-full items-center justify-center rounded-lg bg-neutral-50 text-xs text-neutral-500">Cargando gráfico…</div>});
const number=new Intl.NumberFormat('es-AR',{maximumFractionDigits:3});
const date=new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const valueText=(value:number|null,unit:Metric['unit'])=>value===null?'No informado':unit==='money'?formatCurrency(value):number.format(value)+(unit==='percent'?'%':'');
const dateText=(value:string)=>date.format(new Date(value+'T00:00:00Z'));

class ChartBoundary extends Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<p role="status" className="py-4 text-xs text-neutral-600">No se pudo mostrar el gráfico. Consultá los valores verificados debajo.</p>:this.props.children;}
}

function ChartResult({view}:{view:ChartView}){
  const unknown=view.rows.filter(row=>row.value===null).length;
  const hasValues=view.points.some(row=>row.value!==null);
  if(!view.rows.length)return null;
  return <>
    <p className="text-xs text-neutral-600">{view.metric}{view.unit==='money'?' (ARS)':''}</p>
    {hasValues?<div className="w-full min-w-0" style={{height:view.kind==='line'?230:Math.max(152,view.points.length*35+42)}}>
      <ChartBoundary><Chart view={view}/></ChartBoundary>
    </div>:<p className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">No hay valores conocidos entre las filas mostradas.</p>}
    {view.totalRows>view.rows.length&&<p className="text-xs text-neutral-600">Resultado parcial: {view.rows.length} de {view.totalRows} grupos o clientes.</p>}
    {view.points.length<view.rows.length&&<p className="text-xs text-neutral-600">Gráfico: primeras {view.points.length} de {view.rows.length} filas recibidas.</p>}
    {unknown>0&&<p className="text-xs text-neutral-600">{unknown===1?'1 valor desconocido; no se representa como cero.':unknown+' valores desconocidos; no se representan como cero.'}</p>}

  </>;
}

function SummaryResult({view}:{view:Extract<VisualizationView,{kind:'summary'}>}){
  return <><dl className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
    {view.metrics.map((metric,index)=><div key={metric.label} className={'min-w-0 rounded-lg bg-neutral-50 px-3 py-2 '+(index===0?'sm:col-span-2':'')}><dt className="text-xs text-neutral-600">{metric.label}</dt><dd className="break-words text-base font-medium tabular-nums text-neutral-900">{valueText(metric.value,metric.unit)}</dd></div>)}
  </dl><p className="text-xs text-neutral-600">Ticket promedio: facturación bruta ÷ pedidos no cancelados. Tasa de cancelación: pedidos cancelados ÷ total de pedidos. Sin denominador, no se informa el indicador.</p></>;
}

// Registro de componentes de confianza (el modelo no selecciona componentes ni props).
const renderers={summary:SummaryResult,bar:ChartResult,line:ChartResult} as const;
function Result({view}:{view:VisualizationView}){
  if(view.kind==='summary'){const Renderer=renderers.summary;return <Renderer view={view}/>;}
  const Renderer=renderers[view.kind];return <Renderer view={view}/>;
}
function PartDetails({part}:{part:VisualizationPart}){
  if(part.type!=='sales-summary')return <AssistantResultTable part={part}/>;
  const table=tableForPart(part);
  return <AssistantResultExport part={part} table={table} rows={table.rows}/>;
}
export function AssistantVisualizations({envelope}:{envelope?:VisualizationEnvelope}){
  if(!envelope)return null;
  return <div className="min-w-0 space-y-3" aria-label="Visualizaciones verificadas · Datos ficticios">
    {envelope.parts.map(part=>{
      const view=viewForPart(part);
      return <figure key={part.invocation} className="min-w-0 space-y-3 rounded-xl border border-neutral-200 bg-white p-3 sm:p-4">
        <figcaption><h3 className="break-words text-sm font-medium text-neutral-900">{view.title}</h3><p className="mt-1 text-xs text-neutral-500">{dateText(part.data.from)} – {dateText(part.data.to)} · Datos ficticios</p></figcaption>
        {part.type==='order-groups'&&<p className="text-xs text-neutral-600">{orderCriteria(part)}</p>}
        <Result view={view}/>
        <PartDetails part={part}/>
        {part.type==='customer-ranking'&&part.data.unlinkedOrders>0&&<p className="text-xs text-neutral-600">Pedidos sin cliente vinculado, excluidos del ranking: {part.data.unlinkedOrders}.</p>}
        {'criteria' in part.data&&<p className="break-words text-xs text-neutral-500">{part.data.criteria}</p>}
      </figure>;
    })}
  </div>;
}

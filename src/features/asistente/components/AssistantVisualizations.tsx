'use client';

import { Component, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { formatCurrency } from '@/shared/utils/format.utils';
import type { VisualizationEnvelope } from '../visualizations/visualization.schema';
import { viewForPart, type ChartView, type VisualizationView, type VisualUnit } from '../visualizations/visualization-view';

const Chart=dynamic(()=>import('./AssistantChart'),{ssr:false,loading:()=><div role="status" className="flex h-full items-center justify-center rounded-lg bg-neutral-50 text-xs text-neutral-500">Cargando gráfico…</div>});
const number=new Intl.NumberFormat('es-AR',{maximumFractionDigits:3});
const date=new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const valueText=(value:number|null,unit:VisualUnit)=>value===null?'No informado':unit==='money'?formatCurrency(value):number.format(value);
const dateText=(value:string)=>date.format(new Date(value+'T00:00:00Z'));

class ChartBoundary extends Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<p role="status" className="py-4 text-xs text-neutral-600">No se pudo mostrar el gráfico. Consultá los valores verificados debajo.</p>:this.props.children;}
}

function ChartResult({view}:{view:ChartView}){
  const unknown=view.rows.filter(row=>row.value===null).length;
  const hasValues=view.points.some(row=>row.value!==null);
  if(!view.rows.length)return <p className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">Sin registros para este período y criterio.</p>;
  return <>
    <p className="text-xs text-neutral-600">{view.metric}{view.unit==='money'?' (ARS)':''}</p>
    {hasValues?<div className="w-full min-w-0" style={{height:view.kind==='line'?230:Math.max(152,view.points.length*35+42)}}>
      <ChartBoundary><Chart view={view}/></ChartBoundary>
    </div>:<p className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">No hay valores conocidos entre las filas mostradas.</p>}
    {view.totalRows>view.rows.length&&<p className="text-xs text-neutral-600">Resultado parcial: {view.rows.length} de {view.totalRows} grupos o clientes.</p>}
    {view.points.length<view.rows.length&&<p className="text-xs text-neutral-600">Gráfico: primeras {view.points.length} de {view.rows.length} filas recibidas.</p>}
    {unknown>0&&<p className="text-xs text-neutral-600">{unknown===1?'1 valor desconocido; no se representa como cero.':unknown+' valores desconocidos; no se representan como cero.'}</p>}
    <details className="rounded-lg border border-neutral-200 px-3 py-2">
      <summary className="cursor-pointer rounded text-xs font-medium text-neutral-700 focus-visible:outline-2 focus-visible:outline-central-orange">Ver valores ({view.rows.length})</summary>
      <dl className="mt-2 divide-y divide-neutral-100">{view.rows.map(row=><div key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-xs"><dt className="min-w-0 break-words text-neutral-600">{row.label}</dt><dd className="max-w-full break-all font-medium tabular-nums text-neutral-900">{valueText(row.value,view.unit)}</dd></div>)}</dl>
    </details>
  </>;
}

function SummaryResult({view}:{view:Extract<VisualizationView,{kind:'summary'}>}){
  return <dl className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
    {view.metrics.map(metric=><div key={metric.label} className="min-w-0 rounded-lg bg-neutral-50 px-3 py-2"><dt className="text-xs text-neutral-600">{metric.label}</dt><dd className="break-words text-base font-medium tabular-nums text-neutral-900">{valueText(metric.value,metric.unit)}</dd></div>)}
  </dl>;
}

// Registro de componentes de confianza (el modelo no selecciona componentes ni props).
const renderers={summary:SummaryResult,bar:ChartResult,line:ChartResult} as const;
function Result({view}:{view:VisualizationView}){
  if(view.kind==='summary'){const Renderer=renderers.summary;return <Renderer view={view}/>;}
  const Renderer=renderers[view.kind];return <Renderer view={view}/>;
}
export function AssistantVisualizations({envelope}:{envelope?:VisualizationEnvelope}){
  if(!envelope)return null;
  return <div className="min-w-0 space-y-3" aria-label="Visualizaciones verificadas · Datos ficticios">
    {envelope.parts.map(part=>{
      const view=viewForPart(part);
      return <figure key={part.invocation} className="min-w-0 space-y-3 rounded-xl border border-neutral-200 bg-white p-3 sm:p-4">
        <figcaption><h3 className="break-words text-sm font-medium text-neutral-900">{view.title}</h3><p className="mt-1 text-xs text-neutral-500">{dateText(part.data.from)} – {dateText(part.data.to)} · Datos ficticios</p></figcaption>
        {part.type==='order-groups'&&<p className="text-xs text-neutral-600">Estado: {part.query.status==='valid'?'No cancelados':part.query.status==='all'?'Todos':part.query.status.replaceAll('_',' ')} · Entrega: {part.query.deliveryMethod==='all'?'Todas':part.query.deliveryMethod==='retiro_local'?'Retiro local':'Delivery'}</p>}
        <Result view={view}/>
        {'criteria' in part.data&&<p className="break-words text-xs text-neutral-500">{part.data.criteria}</p>}
      </figure>;
    })}
  </div>;
}

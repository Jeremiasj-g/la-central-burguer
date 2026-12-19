'use client';

import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCurrency } from '@/shared/utils/format.utils';
import { chartDomain, type ChartView } from '../visualizations/visualization-view';

const orange='#A65F08',axis='#737373',grid='#e5e5e5';
const compact=new Intl.NumberFormat('es-AR',{notation:'compact',maximumFractionDigits:1});
const numeric=new Intl.NumberFormat('es-AR',{maximumFractionDigits:3});
const tooltipStyle={backgroundColor:'#fff',border:'1px solid #e5e5e5',borderRadius:8,fontSize:12,whiteSpace:'normal' as const,maxWidth:220,overflowWrap:'anywhere' as const};

export default function AssistantChart({view}:{view:ChartView}){
  const tick=(n:number)=>(view.unit==='money'?'$':'')+compact.format(n);
  const format=(n:unknown)=>typeof n==='number'?(view.unit==='money'?formatCurrency(n):numeric.format(n)):'No informado';
  const periodFormat=new Intl.DateTimeFormat('es-AR',view.periodUnit==='month'?{month:'short',year:'2-digit',timeZone:'UTC'}:{day:'2-digit',month:'2-digit',timeZone:'UTC'});
  const domain=chartDomain(view.points);
  const tooltip=<Tooltip formatter={value=>[format(value),view.metric]} contentStyle={tooltipStyle} cursor={{fill:'#faf5eb',stroke:'#e5e5e5'}} isAnimationActive={false} filterNull={false}/>;
  const tickStyle={fontSize:11,fill:axis};
  return <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={40}>
    {view.kind==='line'?
      <LineChart data={view.points} margin={{top:12,right:14,left:0,bottom:6}} accessibilityLayer aria-label={view.title+' · '+view.metric}>
        <CartesianGrid stroke={grid} vertical={false} strokeDasharray="3 3"/>
        <XAxis type="number" dataKey="time" scale="time" domain={['dataMin','dataMax']} tickFormatter={n=>periodFormat.format(new Date(n))} tick={tickStyle} tickLine={false} axisLine={false} minTickGap={24}/>
        <YAxis type="number" domain={domain} tickFormatter={tick} tick={tickStyle} tickLine={false} axisLine={false} width={58}/>
        <Tooltip formatter={value=>[format(value),view.metric]} labelFormatter={label=>typeof label==='number'?periodFormat.format(new Date(label)):label} contentStyle={tooltipStyle} isAnimationActive={false} filterNull={false}/>
        <Line type="linear" dataKey="value" name={view.metric} stroke={orange} strokeWidth={2.5} dot={{r:3,fill:orange}} activeDot={{r:5}} connectNulls={false} isAnimationActive={false}/>
      </LineChart>:
      <BarChart layout="vertical" data={view.points} margin={{top:4,right:14,left:0,bottom:0}} accessibilityLayer aria-label={view.title+' · '+view.metric}>
        <CartesianGrid stroke={grid} horizontal={false} strokeDasharray="3 3"/>
        <XAxis type="number" domain={domain} tickFormatter={tick} tick={tickStyle} tickLine={false} axisLine={false} minTickGap={18}/>
        <YAxis type="category" dataKey="label" width={104} tickFormatter={value=>String(value).length>15?String(value).slice(0,8)+'…'+String(value).slice(-5):String(value)} tick={tickStyle} tickLine={false} axisLine={false} interval={0}/>
        {tooltip}
        {domain[0]<0&&<ReferenceLine x={0} stroke={axis}/>}
        <Bar dataKey="value" name={view.metric} fill={orange} radius={3} maxBarSize={24} isAnimationActive={false}/>
      </BarChart>
    }
  </ResponsiveContainer>;
}

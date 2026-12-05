'use client';

import { useState } from 'react';
import { SalesForm } from '@/features/venta-mostrador/pages/VentaMostradorPage';
import { DatePickerField } from '@/shared/components/ui/DatePickerField';
import { Select } from '@/shared/components/ui/Select';
import { Button } from '@/shared/components/ui/Button';
import { usePedidosYaReport } from '../hooks/usePedidosYaReport';
import { PedidosYaMetrics } from '../components/PedidosYaMetrics';
import { PedidosYaOrders } from '../components/PedidosYaOrders';
import { PedidosYaImport } from '../components/PedidosYaImport';
import { PedidosYaMappings } from '../components/PedidosYaMappings';
import { PedidosYaSettlements } from '../components/PedidosYaSettlements';
const tabs=['Resumen','Pedidos','Rentabilidad','Operaciones','Liquidaciones','Importaciones','Registro manual'] as const;
type Tab=typeof tabs[number];
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function PedidosYaPage(){
 const [tab,setTab]=useState<Tab>('Resumen'),[from,setFrom]=useState(()=>today().slice(0,7)+'-01'),[to,setTo]=useState(today),[search,setSearch]=useState(''),[status,setStatus]=useState('all'),[page,setPage]=useState(1),[version,setVersion]=useState(0),[locked,setLocked]=useState(false);
 const active=tab!=='Importaciones'&&tab!=='Registro manual';
 const report=usePedidosYaReport(from,to,tab==='Pedidos'?search:'',tab==='Pedidos'?status:'all',tab==='Pedidos'?page:1,version,active);
 function refresh(){setVersion(v=>v+1);}
 function switchTab(next:Tab){if(next===tab||locked)return;setTab(next);}
 const input='h-10 min-w-0 rounded-sm border border-neutral-200 bg-white px-3 text-sm focus-visible:outline-central-orange';
 return <div className="min-w-0 space-y-5">
 <h1 className="text-[28px] font-semibold tracking-tight text-neutral-950 sm:text-[34px]">PedidosYa</h1>
 <nav aria-label="Secciones de PedidosYa" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-neutral-200">{tabs.map(t=><button key={t} type="button" onClick={()=>switchTab(t)} disabled={locked&&t!==tab} aria-current={tab===t?'page':undefined} className={'border-b-2 px-1 py-3 text-sm font-medium transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-central-orange '+(tab===t?'border-[#EA044E] text-[#C80041]':'border-transparent text-neutral-500 hover:text-neutral-900')}>{t}</button>)}</nav>
 {locked&&<p role="status" className="text-xs text-neutral-500">Guardá o descartá el formulario antes de cambiar de sección.</p>}
 {active&&<div className="flex flex-wrap items-end gap-3">
 <div className="grid min-w-40 gap-1 text-xs text-neutral-600">Desde<DatePickerField ariaLabel="Desde" value={from} maxDate={to} allowClear={false} disabled={locked} onChange={v=>{setFrom(v);setPage(1);}}/></div>
 <div className="grid min-w-40 gap-1 text-xs text-neutral-600">Hasta<DatePickerField ariaLabel="Hasta" value={to} minDate={from} allowClear={false} disabled={locked} onChange={v=>{setTo(v);setPage(1);}}/></div>
 {tab==='Pedidos'&&<><label className="grid min-w-40 flex-1 gap-1 text-xs text-neutral-600">Buscar pedido, tienda o artículo<input className={input} type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label><div className="w-40"><Select aria-label="Estado del pedido" variant="light" value={status} onValueChange={v=>{setStatus(v);setPage(1);}} options={[{value:'all',label:'Todos los estados'},{value:'delivered',label:'Entregados'},{value:'cancelled',label:'Cancelados'},{value:'other',label:'Otros'}]}/></div></>}
 <Button type="button" variant="secondary" disabled={report.loading} onClick={refresh}>Actualizar</Button></div>}
 {active&&report.error&&<div role="alert" className="rounded-xl border border-red-200 bg-white p-4 text-sm text-red-700">{report.error}</div>}
 {active&&report.loading&&<div role="status" aria-label="Cargando informe" className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({length:4},(_,i)=><div key={i} className="h-28 animate-pulse rounded-xl bg-neutral-200/70 motion-reduce:animate-none"/>)}</div>}
 {report.data&&(tab==='Resumen'||tab==='Rentabilidad'||tab==='Operaciones')&&<PedidosYaMetrics tab={tab} stats={report.data.stats}/>}
 {report.data&&tab==='Pedidos'&&<PedidosYaOrders report={report.data} page={page} onPage={setPage} onChange={refresh}/>}
 {tab==='Liquidaciones'&&<PedidosYaSettlements from={from} to={to} stats={report.data?.stats??null} onLock={setLocked}/>}
 {tab==='Importaciones'&&<><PedidosYaImport onChange={refresh} onLock={setLocked}/><PedidosYaMappings/></>}
 {tab==='Registro manual'&&<div className="counter-wallet"><SalesForm channel="pedidosya" onLock={setLocked}/></div>}
 </div>;
}

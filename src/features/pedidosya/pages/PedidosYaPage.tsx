'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAdminUnsavedChanges } from '@/shared/components/layout/AdminUnsavedChanges';
import { PedidosYaExportButton } from '../components/PedidosYaExportButton';
import { exportPedidosYaOrders,exportPedidosYaStats } from '../utils/pedidosya-export.utils';
import { getReportRows, getLatestImportedDate } from '../services/pedidosya.service';
import type { ImportedPeriod,OrderSort,OrderSortKey } from '../types/pedidosya.types';
import { SalesForm } from '@/features/venta-mostrador/pages/VentaMostradorPage';
import { DatePickerField } from '@/shared/components/ui/DatePickerField';
import { Select } from '@/shared/components/ui/Select';
import { Button } from '@/shared/components/ui/Button';
import { usePedidosYaReport } from '../hooks/usePedidosYaReport';
import { PedidosYaCharts } from '../components/PedidosYaCharts';
import { PedidosYaMetrics } from '../components/PedidosYaMetrics';
import { PedidosYaOrders } from '../components/PedidosYaOrders';
import { PedidosYaImport } from '../components/PedidosYaImport';
import { PedidosYaMappings } from '../components/PedidosYaMappings';
import { PedidosYaSettlements } from '../components/PedidosYaSettlements';
const tabs=['Resumen','Pedidos','Rentabilidad','Operaciones','Liquidaciones','Importaciones','Registro manual'] as const;
type Tab=typeof tabs[number];
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function PedidosYaPage(){
 const [tab,setTab]=useState<Tab>('Resumen'),[from,setFrom]=useState(()=>today().slice(0,7)+'-01'),[to,setTo]=useState(today),[search,setSearch]=useState(''),[status,setStatus]=useState('all'),[page,setPage]=useState(1),[version,setVersion]=useState(0),[locked,setLocked]=useState(false),[saving,setSaving]=useState(false),[sort,setSort]=useState<OrderSort>({key:'ordered_on',descending:true}),[exporting,setExporting]=useState(false);
 const requestNavigation=useAdminUnsavedChanges(locked);
 const updateLock=useCallback((dirty:boolean,busy=false)=>{setLocked(dirty);setSaving(busy);},[]);
 const periodTouched=useRef(false);
 useEffect(()=>{let active=true;void getLatestImportedDate().then(date=>{if(active&&!periodTouched.current&&date&&date.slice(0,7)<today().slice(0,7)){setFrom(date.slice(0,7)+'-01');setTo(date);}}).catch(()=>{/* El informe muestra los errores de conexión; conservar el período inicial. */});return()=>{active=false;};},[]);
 const active=tab!=='Importaciones'&&tab!=='Registro manual';
 const report=usePedidosYaReport(from,to,tab==='Pedidos'?search:'',tab==='Pedidos'?status:'all',tab==='Pedidos'?page:1,sort,version,active);
 function refresh(){setVersion(v=>v+1);}
 function switchTab(next:Tab){if(next===tab||saving)return;requestNavigation(()=>setTab(next));}
 function imported(period:ImportedPeriod){periodTouched.current=true;setFrom(period.from);setTo(period.to);setPage(1);setSearch('');setStatus('all');refresh();setTab('Resumen');if(period.limited)toast.info('Se muestra el último año del archivo. Podés consultar períodos anteriores desde las fechas.');}
 function changeSort(key:OrderSortKey){setSort(s=>({key,descending:s.key===key?!s.descending:key==='ordered_on'||key==='gross'||key==='estimated_net'}));setPage(1);}
 async function exportExcel(){if(exporting||report.loading||!report.data?.stats.total)return;setExporting(true);try{if(tab==='Pedidos'){const rows=await getReportRows(from,to,search,status,sort);exportPedidosYaOrders(rows,from,to);}else exportPedidosYaStats(report.data.stats,from,to);}catch(e){toast.error(e instanceof Error?e.message:'No se pudo exportar el informe.');}finally{setExporting(false);}}
 const input='h-10 min-w-0 rounded-sm border border-neutral-200 bg-white px-3 text-sm focus-visible:outline-central-orange';
 return <div className="min-w-0 space-y-5">
 <h1 className="text-[28px] font-semibold tracking-tight text-neutral-950 sm:text-[34px]">PedidosYa</h1>
 <nav aria-label="Secciones de PedidosYa" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-neutral-200">{tabs.map(t=><button key={t} type="button" onClick={()=>switchTab(t)} disabled={exporting||saving} aria-current={tab===t?'page':undefined} className={'border-b-2 px-1 py-3 text-sm font-medium transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-central-orange '+(tab===t?'border-[#EA044E] text-[#C80041]':'border-transparent text-neutral-500 hover:text-neutral-900')}>{t}</button>)}</nav>
 {locked&&<p role="status" className="text-xs text-neutral-500">Tenés cambios sin guardar.</p>}
 {active&&<div className="flex flex-wrap items-end gap-3">
 <div className="grid min-w-40 gap-1 text-xs text-neutral-600">Desde<DatePickerField ariaLabel="Desde" value={from} maxDate={to} allowClear={false} disabled={locked||exporting} onChange={v=>{periodTouched.current=true;setFrom(v);setPage(1);}}/></div>
 <div className="grid min-w-40 gap-1 text-xs text-neutral-600">Hasta<DatePickerField ariaLabel="Hasta" value={to} minDate={from} allowClear={false} disabled={locked||exporting} onChange={v=>{periodTouched.current=true;setTo(v);setPage(1);}}/></div>
 {tab==='Pedidos'&&<><label className="grid min-w-40 flex-1 gap-1 text-xs text-neutral-600">Buscar pedido, tienda o artículo<input className={input} type="search" placeholder="Buscar pedido, tienda o artículo" disabled={exporting} value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label><div className="w-40"><Select aria-label="Estado del pedido" variant="light" disabled={exporting} value={status} onValueChange={v=>{setStatus(v);setPage(1);}} options={[{value:'all',label:'Todos los estados'},{value:'delivered',label:'Entregados'},{value:'cancelled',label:'Cancelados'},{value:'other',label:'Otros'}]}/></div></>}
 <div className="ml-auto flex flex-wrap items-center gap-2"><Button type="button" variant="secondary" size="sm" className="!rounded-[11px] !text-[12px]" disabled={report.loading||exporting} onClick={refresh}><RefreshCw size={14}/> Actualizar</Button>{tab!=='Liquidaciones'&&<PedidosYaExportButton busy={exporting} disabled={report.loading||!report.data?.stats.total||!!report.error} onClick={()=>void exportExcel()}/>}</div></div>}
 {active&&tab!=='Pedidos'&&report.error&&<div role="alert" className="rounded-xl border border-red-200 bg-white p-4 text-sm text-red-700">{report.error}</div>}
 {active&&tab!=='Pedidos'&&report.loading&&<div role="status" aria-label="Cargando informe" className="space-y-5"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({length:tab==='Resumen'?8:4},(_,i)=><div key={i} className="h-28 animate-pulse rounded-xl bg-neutral-200/70 motion-reduce:animate-none"/>)}</div>{tab!=='Liquidaciones'&&<div className="grid gap-5 xl:grid-cols-2">{[0,1].map(i=><div key={i} className="h-[310px] animate-pulse rounded-[16px] bg-neutral-200/70 motion-reduce:animate-none"/>)}</div>}</div>}
 {report.data&&report.data.stats.total===0&&(tab==='Resumen'||tab==='Rentabilidad'||tab==='Operaciones')&&<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-5 py-4 text-sm text-neutral-600"><p>No hay pedidos guardados en este período. Importá un reporte o ajustá las fechas.</p><Button type="button" size="sm" variant="secondary" onClick={()=>switchTab('Importaciones')}>Ir a importaciones</Button></div>}
 {report.data&&(tab==='Resumen'||tab==='Rentabilidad'||tab==='Operaciones')&&<><PedidosYaMetrics tab={tab} stats={report.data.stats}/><PedidosYaCharts tab={tab} report={report.data}/></>}
 {tab==='Pedidos'&&<PedidosYaOrders report={report.data} page={page} onPage={setPage} onChange={refresh} sort={sort} onSort={changeSort} loading={report.loading} error={report.error}/>}
 {tab==='Liquidaciones'&&<PedidosYaSettlements from={from} to={to} stats={report.data?.stats??null} onLock={updateLock}/>}
 {tab==='Importaciones'&&<><PedidosYaImport onChange={imported} onLock={updateLock}/><PedidosYaMappings/></>}
 {tab==='Registro manual'&&<div className="counter-wallet"><SalesForm channel="pedidosya" onLock={updateLock}/></div>}
 </div>;
}

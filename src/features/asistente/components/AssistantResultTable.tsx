'use client';

import { useId,useState } from 'react';
import { ArrowDown,ArrowDownUp,ArrowUp,Search } from 'lucide-react';
import { TablePagination } from '@/shared/components/ui/TablePagination';
import { formatCurrency } from '@/shared/utils/format.utils';
import type { VisualizationPart } from '../visualizations/visualization.schema';
import { paginateRows,selectRows,tableForPart,type Cell,type ResultColumn,type SortOrder } from '../visualizations/visualization-table';
import { AssistantResultExport } from './AssistantResultExport';

const PAGE_SIZE=5;
const number=new Intl.NumberFormat('es-AR',{maximumFractionDigits:3});
function display(value:Cell,column:ResultColumn){
  if(value===null)return 'No informado';
  if(typeof value==='string')return value;
  return column.kind==='money'?formatCurrency(value):number.format(value);
}

export function AssistantResultTable({part}:{part:VisualizationPart}){
  const [search,setSearch]=useState('');
  const [sort,setSort]=useState<SortOrder|null>(null);
  const [page,setPage]=useState(1);
  const id=useId();
  const table=tableForPart(part);
  const filtered=selectRows(table,search,sort);
  const visible=paginateRows(filtered,page,PAGE_SIZE);
  function changeSort(column:number){
    setSort(current=>({column,direction:current?.column===column&&current.direction==='asc'?'desc':'asc'}));
    setPage(1);
  }
  return <section aria-label="Tabla de datos verificados" className="min-w-0 space-y-2">
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0 flex-1 basis-36">
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-neutral-600">Buscar en la tabla</label>
        <div className="relative">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"/>
          <input id={id} type="search" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} placeholder={'Buscar '+table.columns[0].label.toLowerCase()} className="h-9 w-full min-w-0 rounded-sm border border-neutral-200 bg-white pl-9 pr-2 text-sm text-neutral-900 outline-none transition focus:border-central-orange focus:ring-2 focus:ring-central-orange/25"/>
        </div>
      </div>
      <AssistantResultExport part={part} table={table} rows={filtered} filter={{search,sort}}/>
    </div>
    <p className="text-xs text-neutral-600">La búsqueda, el orden y la descarga se aplican a las filas recibidas; no modifican el gráfico.</p>
    <div className="overflow-hidden rounded-lg border border-neutral-200">
      <div tabIndex={0} role="region" aria-label="Datos de la tabla" className="max-w-full overflow-x-auto focus-visible:outline-2 focus-visible:outline-central-orange">
        <table className="w-full border-collapse text-xs text-neutral-800">
          <thead className="bg-neutral-50"><tr>{table.columns.map((column,index)=><th key={column.label} scope="col" aria-sort={sort?.column===index?(sort.direction==='asc'?'ascending':'descending'):'none'} className={'border-b border-neutral-200 p-2 align-bottom font-medium '+(column.kind==='text'?'text-left':'text-right')}>
            <button type="button" onClick={()=>changeSort(index)} className={'flex w-full items-center gap-1 rounded text-xs font-medium text-neutral-700 hover:text-central-ember focus-visible:outline-2 focus-visible:outline-central-orange '+(column.kind==='text'?'text-left':'justify-end text-right')}>
              <span>{column.label}</span>{sort?.column===index?(sort.direction==='asc'?<ArrowUp size={12} className="shrink-0"/>:<ArrowDown size={12} className="shrink-0"/>):<ArrowDownUp size={12} className="shrink-0 text-neutral-400"/>}
            </button>
          </th>)}</tr></thead>
          <tbody>{visible.rows.length?visible.rows.map(row=><tr key={String(row[0])} className="border-b border-neutral-100 last:border-b-0 hover:bg-neutral-50">
            {row.map((cell,index)=><td key={index} className={'break-words p-2 align-top '+(table.columns[index].kind==='text'?'text-left':'text-right tabular-nums')}>{display(cell,table.columns[index])}</td>)}
          </tr>):<tr><td colSpan={table.columns.length} className="p-5 text-center text-neutral-600">{table.rows.length?'No hay coincidencias con la búsqueda.':'No hay registros para este período y criterio.'}</td></tr>}</tbody>
        </table>
      </div>
      <div className="[&>div]:flex-wrap [&>div>div]:flex-wrap [&>div>div>span]:min-w-0"><TablePagination page={visible.page} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage}/></div>
    </div>
  </section>;
}

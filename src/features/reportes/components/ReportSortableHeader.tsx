'use client';

import { ArrowDown, ArrowDownUp, ArrowUp } from 'lucide-react';
export type ReportSort = {key:string;descending:boolean};
export function nextReportSort(current:ReportSort,key:string,descending=true):ReportSort{
  return {key,descending:current.key===key?!current.descending:descending};
}
export function compareReportValues(a:string|number|null,b:string|number|null,descending:boolean){
  if(a===null||b===null)return a===b?0:a===null?1:-1;
  const result=typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b),'es-AR',{numeric:true,sensitivity:'base'});
  return descending?-result:result;
}
export function ReportSortableHeader({label,column,sort,onSort,align='right'}:{label:string;column:string;sort:ReportSort;onSort:(key:string)=>void;align?:'left'|'right'}){
  const active=sort.key===column;
  return <th scope="col" aria-sort={active?(sort.descending?'descending':'ascending'):'none'} className={'border-b border-b-[#D1D5DB] px-4 py-3 '+(align==='left'?'text-left':'text-right')}>
    <button type="button" onClick={()=>onSort(column)} className="inline-flex items-center gap-1.5 font-medium transition-colors duration-200 motion-reduce:transition-none hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange">
      {label}{active?(sort.descending?<ArrowDown size={12}/>:<ArrowUp size={12}/>):<ArrowDownUp size={12} className="text-neutral-400"/>}
    </button>
  </th>;
}

'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import type { VisualizationPart } from '../visualizations/visualization.schema';
import { resultCsv, resultFilename } from '../visualizations/visualization-export';
import type { Cell, ResultTable, SortOrder } from '../visualizations/visualization-table';

export function AssistantResultExport({part,table,rows,filter}:{part:VisualizationPart;table:ResultTable;rows:Cell[][];filter?:{search:string;sort:SortOrder|null}}){
  const [error,setError]=useState('');
  function download(){
    let url:string|undefined;
    let link:HTMLAnchorElement|undefined;
    try{
      url=URL.createObjectURL(new Blob([resultCsv(part,table,rows,filter)],{type:'text/csv;charset=utf-8'}));
      link=document.createElement('a');link.href=url;link.download=resultFilename(part);
      document.body.appendChild(link);link.click();setError('');
    }catch{setError('No se pudo preparar el CSV. Volvé a intentar.');}
    finally{
      link?.remove();
      if(url){const resource=url;setTimeout(()=>URL.revokeObjectURL(resource),1000);}
    }
  }
  return <div className="flex min-w-0 flex-col items-start gap-1">
    <Button type="button" size="sm" variant="secondary" disabled={!rows.length} onClick={download}><Download size={15} aria-hidden="true"/> Descargar CSV ({rows.length})</Button>
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
}

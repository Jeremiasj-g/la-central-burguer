import type { VisualizationPart } from './visualization.schema';
import { orderCriteria, type Cell, type ResultTable, type SortOrder } from './visualization-table';

// Los números conservan su tipo, incluso negativos. Sólo las cadenas se neutralizan.
export function csvCell(value:Cell):string {
  if(value===null)return '';
  if(typeof value==='number')return String(value).replace('.',',');
  const normalized=value.normalize('NFKC');
  const safe=/^[\s\u200B-\u200F\u202A-\u202E\u2060\uFEFF]*[=+@-]|^[\t\r\n]/u.test(normalized)?"'"+value:value;
  return '"'+safe.replaceAll('"','""')+'"';
}

export function resultCsv(part:VisualizationPart,table:ResultTable,rows:Cell[][],filter:{search:string;sort:SortOrder|null}={search:'',sort:null}):string {
  const orderLabels={period:'grupo/período',amount:'facturación',orders:'pedidos'};
  const productLabels={units:'unidades',revenue:'facturación',grossMargin:'margen bruto'};
  const criteria=part.type==='order-groups'?orderCriteria(part)+' · '+part.data.criteria+' Orden original: '+orderLabels[part.query.sortBy]+'; límite '+part.query.limit:
    part.type==='product-sales'?part.data.criteria+' Orden original: '+productLabels[part.query.sortBy]+'; límite '+part.query.limit:
    part.type==='customer-ranking'?'Ranking por '+(part.data.metric==='amount'?'facturación':'pedidos')+'; límite '+part.data.limit+'; pedidos sin cliente vinculado: '+part.data.unlinkedOrders:
    'Pedidos no cancelados; ticket = facturación / pedidos válidos; tasa = cancelados / total × 100.';
  const order=filter.sort&&table.columns[filter.sort.column]?table.columns[filter.sort.column].label+' '+(filter.sort.direction==='asc'?'ascendente':'descendente'):'Orden recibido';
  const metadata:Cell[]=[part.data.source,part.data.from,part.data.to,criteria,filter.search.trim()||'Sin búsqueda',order,table.totalRows,table.rows.length,rows.length];
  const header=['Origen (datos ficticios)','Desde','Hasta','Criterio','Búsqueda en tabla','Orden en tabla','Total de registros del resultado','Registros recibidos','Registros exportados',...table.columns.map(column=>column.label)];
  return '\uFEFF'+[header,...rows.map(row=>[...metadata,...row])].map(row=>row.map(csvCell).join(';')).join('\r\n');
}

export function resultFilename(part:VisualizationPart) {
  return 'central-assistant-demo-'+part.type+'-'+part.data.from+'-'+part.data.to+'-'+part.invocation+'.csv';
}

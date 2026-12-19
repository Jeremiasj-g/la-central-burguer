import type { VisualizationPart } from './visualization.schema';

export type Cell = string | number | null;
export type ResultColumn = {label:string;kind:'text'|'count'|'money'|'percent'};
export type ResultTable = {columns:ResultColumn[];rows:Cell[][];totalRows:number};
export type SortOrder = {column:number;direction:'asc'|'desc'};
export type Metric = {label:string;value:number|null;unit:'money'|'count'|'percent'};
const col=(label:string,kind:ResultColumn['kind']='text'):ResultColumn=>({label,kind});
const round=(value:number)=>Number(value.toFixed(2));

export function summaryMetrics(data:Extract<VisualizationPart,{type:'sales-summary'}>['data']):Metric[]{
  const total=data.validOrders+data.cancelledOrders;
  return [
    {label:'Facturación bruta con envío',value:data.grossAmountArs,unit:'money'},
    {label:'Pedidos no cancelados',value:data.validOrders,unit:'count'},
    {label:'Ticket promedio con envío',value:data.validOrders?round(data.grossAmountArs/data.validOrders):null,unit:'money'},
    {label:'Pedidos cancelados',value:data.cancelledOrders,unit:'count'},
    {label:'Tasa de cancelación',value:total?round(data.cancelledOrders/total*100):null,unit:'percent'},
    {label:'Clientes vinculados',value:data.linkedCustomers,unit:'count'},
    {label:'Pedidos sin cliente vinculado',value:data.unlinkedOrders,unit:'count'},
  ];
}
export function tableForPart(part:VisualizationPart):ResultTable {
  switch(part.type){
    case 'sales-summary': {
      const rows=summaryMetrics(part.data).map(metric=>[metric.label,metric.value,metric.unit==='money'?'ARS':metric.unit==='percent'?'%':'Cantidad']);
      return {columns:[col('Indicador'),col('Valor','count'),col('Unidad')],rows,totalRows:rows.length};
    }
    case 'customer-ranking':
      return {columns:[col('Cliente'),col('Facturación con envío (ARS)','money'),col('Pedidos no cancelados','count')],rows:part.data.rows.map(row=>[row.customer,row.amountArs,row.orderCount]),totalRows:part.data.matchingCustomers};
    case 'order-groups': {
      const labels={day:'Día',month:'Mes',status:'Estado',source:'Origen',deliveryMethod:'Modalidad'};
      return {columns:[col(labels[part.query.groupBy]),col('Pedidos','count'),col('Facturación no cancelada con envío (ARS)','money'),col('Cancelados','count')],rows:part.data.rows.map(row=>[row.label,row.orders,row.amount,row.cancelled]),totalRows:part.data.totalGroups};
    }
    case 'product-sales':
      return {columns:[col(part.query.groupBy==='product'?'Producto':'Categoría'),col('Unidades','count'),col('Facturación sin envío (ARS)','money'),col('Margen bruto (ARS)','money'),col('Filas sin costo','count')],rows:part.data.rows.map(row=>[row.name,row.units,row.revenue,row.grossMargin,row.missingCostRows]),totalRows:part.data.totalGroups};
  }
}

const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim();
const collator=new Intl.Collator('es-AR',{numeric:true,sensitivity:'base'});
export function selectRows(table:ResultTable,search:string,sort:SortOrder|null):Cell[][] {
  const term=normalize(search);
  const filtered=table.rows.filter(row=>normalize(String(row[0])).includes(term));
  if(!sort||!table.columns[sort.column])return filtered;
  return filtered.map((row,index)=>({row,index})).sort((a,b)=>{
    const x=a.row[sort.column],y=b.row[sort.column];
    if(x===null||y===null)return x===y?a.index-b.index:x===null?1:-1;
    const cmp=typeof x==='number'&&typeof y==='number'?x-y:collator.compare(String(x),String(y));
    return (sort.direction==='asc'?cmp:-cmp)||a.index-b.index;
  }).map(item=>item.row);
}

export function paginateRows(rows:Cell[][],page:number,pageSize:number){
  const safePage=Math.min(Math.max(1,page),Math.max(1,Math.ceil(rows.length/pageSize)));
  return {page:safePage,rows:rows.slice((safePage-1)*pageSize,safePage*pageSize)};
}

export function orderCriteria(part:Extract<VisualizationPart,{type:'order-groups'}>){
  const {status,deliveryMethod}=part.query;
  return 'Estado: '+(status==='valid'?'No cancelados':status==='all'?'Todos':status.replaceAll('_',' '))+' · Entrega: '+(deliveryMethod==='all'?'Todas':deliveryMethod==='retiro_local'?'Retiro local':'Delivery');
}

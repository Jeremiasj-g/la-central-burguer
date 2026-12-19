import type { VisualizationPart } from './visualization.schema';

export type VisualUnit='money'|'count';
export type ChartPoint={label:string;value:number|null;time?:number};
export type ChartView={
  kind:'bar'|'line';title:string;metric:string;unit:VisualUnit;
  rows:ChartPoint[];points:ChartPoint[];totalRows:number;periodUnit?:'day'|'month';
};
type SummaryView={kind:'summary';title:string;metrics:{label:string;value:number;unit:VisualUnit}[]};
export type VisualizationView=ChartView|SummaryView;
const MAX_BARS=12;

function timeOf(label:string,group:'day'|'month'){
  const iso=group==='month'?label+'-01':label;
  const ms=Date.parse(iso+'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(iso)&&Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===iso?ms:undefined;
}

function chart(title:string,metric:string,unit:VisualUnit,rows:ChartPoint[],totalRows:number,periodUnit?:'day'|'month'):ChartView {
  // Sólo una serie cronológica completa, con fechas verificables, utiliza escala temporal.
  if(periodUnit&&rows.length>1&&rows.length===totalRows&&rows.every(row=>timeOf(row.label,periodUnit)!==undefined)){
    const points=rows.map(row=>({...row,time:timeOf(row.label,periodUnit)})).sort((a,b)=>a.time!-b.time!);
    return {kind:'line',title,metric,unit,rows:points,points,totalRows,periodUnit};
  }
  return {kind:'bar',title,metric,unit,rows,points:rows.slice(0,MAX_BARS),totalRows};
}

export function viewForPart(part:VisualizationPart):VisualizationView {
  switch(part.type){
    case 'sales-summary':
      return {kind:'summary',title:'Resumen de ventas',metrics:[
        {label:'Facturación bruta con envío',value:part.data.grossAmountArs,unit:'money'},
        {label:'Pedidos no cancelados',value:part.data.validOrders,unit:'count'},
        {label:'Pedidos cancelados',value:part.data.cancelledOrders,unit:'count'},
        {label:'Clientes vinculados',value:part.data.linkedCustomers,unit:'count'},
        {label:'Pedidos sin cliente vinculado',value:part.data.unlinkedOrders,unit:'count'},
      ]};
    case 'customer-ranking': {
      const byAmount=part.data.metric==='amount';
      return chart('Ranking de clientes',byAmount?'Facturación bruta con envío':'Pedidos no cancelados',byAmount?'money':'count',part.data.rows.map(row=>({label:row.customer,value:byAmount?row.amountArs:row.orderCount})),part.data.matchingCustomers);
    }
    case 'order-groups': {
      const {groupBy,status,sortBy}=part.query;
      const byOrders=sortBy==='orders'||status==='cancelado';
      const names={day:'día',month:'mes',status:'estado',source:'origen',deliveryMethod:'modalidad de entrega'};
      return chart('Pedidos por '+names[groupBy],byOrders?'Cantidad de pedidos':'Facturación bruta no cancelada con envío',byOrders?'count':'money',part.data.rows.map(row=>({label:row.label,value:byOrders?row.orders:row.amount})),part.data.totalGroups,groupBy==='day'||groupBy==='month'?groupBy:undefined);
    }
    case 'product-sales': {
      const {groupBy,sortBy}=part.query;
      const metric=sortBy==='units'?'Unidades vendidas':sortBy==='grossMargin'?'Margen bruto de líneas':'Facturación de artículos sin envío';
      return chart('Ventas por '+(groupBy==='product'?'producto':'categoría'),metric,sortBy==='units'?'count':'money',part.data.rows.map(row=>({label:row.name,value:row[sortBy]})),part.data.totalGroups);
    }
  }
}

export function chartDomain(points:readonly ChartPoint[]):[number,number]{
  const known=points.flatMap(row=>row.value===null?[]:[row.value]);
  const min=Math.min(0,...known),max=Math.max(0,...known);
  return min===max?[0,1]:[min,max];
}

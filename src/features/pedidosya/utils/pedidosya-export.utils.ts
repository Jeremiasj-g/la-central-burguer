import { exportSimpleTableToExcel } from '@/features/reportes/utils/xlsx-export.utils';
import { fields, type ReportRow, type Stats } from '../types/pedidosya.types';
export function exportPedidosYaOrders(rows:ReportRow[],from:string,to:string){
 const textKeys=new Set(['store','external_id','ordered_on','status_label','articles','cancellation_reason']);
 const durationKeys=new Set(['preparation_minutes','delivery_minutes','pickup_delivery_minutes']);
 const columns=fields.map(([key,header])=>({header,key,width:textKeys.has(key)?28:22,kind:textKeys.has(key)?'text' as const:durationKeys.has(key)?'number' as const:'currency' as const}));
 exportSimpleTableToExcel({filename:'pedidosya-pedidos-'+from+'-a-'+to,sheetName:'Pedidos',columns:[...columns,{header:'Ingreso estimado',key:'estimated_net',width:24,kind:'currency'},{header:'Ingreso informado',key:'reported_net',width:24,kind:'currency'},{header:'Costo histórico',key:'cost',width:24,kind:'currency'},{header:'Venta interna',key:'order_code',width:20}],rows:rows.map(row=>({...row,articles:row.raw_description}))});
}
const metricLabels:Record<keyof Stats,string>={total:'Pedidos totales',delivered:'Entregados',cancelled:'Cancelados',gross_count:'Entregados con bruto',gross:'Facturación bruta',net_count:'Entregados con ingreso estimado',estimated_net:'Ingreso estimado',net_gross:'Bruto con datos completos',reported_count:'Entregados con ingreso informado',reported_net:'Ingreso informado',payout:'Importe de pago',cash:'Efectivo',debt:'Adeudado',store_discount:'Descuentos del local',advertising:'Publicidad',taxes:'Impuestos',commission:'Comisión PedidosYa',online_fee:'Comisión online',operational_fee:'Gastos operativos',other_fee:'Otros cargos',preparation_minutes:'Preparación promedio (min)',delivery_minutes:'Entrega promedio (min)',pickup_delivery_minutes:'Retiro a entrega promedio (min)',margin_count:'Entregados con margen calculable',contribution:'Margen de contribución',linked:'Entregados vinculados'};
export function exportPedidosYaStats(stats:Stats,from:string,to:string){
 exportSimpleTableToExcel({filename:'pedidosya-resumen-'+from+'-a-'+to,sheetName:'Resumen',columns:[{header:'Indicador',key:'label',width:45},{header:'Valor',key:'value',width:25,kind:'number'}],rows:(Object.keys(metricLabels) as (keyof Stats)[]).map(key=>({label:metricLabels[key],value:stats[key]}))});
}

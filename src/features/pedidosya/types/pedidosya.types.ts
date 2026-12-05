export const fields = [
 ['store','Tienda',true],['external_id','Número de pedido',true],['ordered_on','Fecha del pedido',true],['status_label','Estado',true],
 ['gross','Facturación bruta',false],['store_discount','Descuento del local',false],['advertising','Publicidad',false],['taxes','Impuestos',false],
 ['commission','Comisión PedidosYa',false],['online_fee','Comisión pagos online',false],['operational_fee','Gastos operativos',false],['other_fee','Otros cargos',false],
 ['payout','Importe de pago',false],['cash','Efectivo cobrado',false],['debt','Importe adeudado',false],
 ['preparation_minutes','Preparación (min)',false],['delivery_minutes','Entrega (min)',false],['pickup_delivery_minutes','Retiro a entrega (min)',false],
 ['cancellation_reason','Motivo de cancelación',false],['articles','Artículos del pedido',false],
] as const;
export type Field = typeof fields[number][0];
export type Mapping = Partial<Record<Field,string>>;
export type Status = 'delivered'|'cancelled'|'other';
export type ImportedRow = Partial<Record<Field,string|number|null>> & {status:Status;platform_income?:number|null;order_hour?:number|null;platform_details?:Record<string,string|number|null>};
export type ReportRow = Record<Field,string|number|null> & {status:Status} & {id:string; internal_order_id:string|null; order_code:string|null; raw_description:string|null; estimated_net:number|null; reported_net:number|null; cost:number|null;platform_income:number|null;platform_details:Record<string,string|number|null>|null};
export interface Stats {
 total:number; delivered:number; cancelled:number; gross_count:number; gross:number|null; net_count:number; estimated_net:number|null; net_gross:number|null;
 platform_income:number|null;platform_count:number;cancelled_income:number|null; reported_count:number; reported_net:number|null; payout:number|null; cash:number|null; debt:number|null;
 store_discount:number|null; advertising:number|null; taxes:number|null; commission:number|null; online_fee:number|null; operational_fee:number|null; other_fee:number|null;
 preparation_minutes:number|null; delivery_minutes:number|null; pickup_delivery_minutes:number|null; margin_count:number; contribution:number|null; linked:number;
}
export interface DailyMetric {day:string;delivered:number;cancelled:number;gross:number|null;income:number|null;preparation:number|null;delivery:number|null}
export interface Report { stats:Stats; rows:ReportRow[]; daily:DailyMetric[]; hours:{hour:number;orders:number}[]; reasons:{reason:string;orders:number}[] }

export interface ImportResult {inserted:number;updated:number;skipped:number}
export interface ImportHistory extends ImportResult {id:string; filename:string; created_at:string; row_count:number}
export interface Settlement {id:string;store:string;period_start:string;period_end:string;reference:string;received_on:string;received_amount:number;notes:string|null}
export type SettlementInput = Omit<Settlement,'id'>;
export interface Revision {id:number; created_at:string; previous_row:ImportedRow; next_row:ImportedRow}

export type ProductMapping = {id:string;store:string;external_name:string;product_id:string};

export type OrderSortKey = 'external_id'|'ordered_on'|'status_label'|'gross'|'estimated_net'|'order_code';
export type OrderSort = {key:OrderSortKey;descending:boolean};
export type ImportedPeriod = {from:string;to:string;limited:boolean};

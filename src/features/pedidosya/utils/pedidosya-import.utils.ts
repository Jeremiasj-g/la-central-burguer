import { businessDay } from '../../reportes/utils/report-dates.utils';
import { fields, type Field, type ImportedRow, type Mapping, type Status } from '../types/pedidosya.types';

export function normalize(value:string) {return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function parseDelimited(input:string,delimiter:string):string[][] {
 const rows:string[][]=[]; let row:string[]=[];let cell='';let quoted=false;
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(c==='"'){if(quoted&&input[i+1]==='"'){cell+='"';i++;}else if(quoted||cell===''){quoted=!quoted;}else cell+=c;}
  else if(!quoted&&c===delimiter){row.push(cell);cell='';}
  else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&input[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}
  else cell+=c;
 }
 if(quoted)throw new Error('El CSV contiene comillas sin cerrar.');
 row.push(cell);if(row.some(v=>v.trim()))rows.push(row);
 return rows;
}
export function parseCsv(text:string):string[][] {
 const input=text.replace(/^\uFEFF/,'');
 const candidates=[';',',','\t'].flatMap(delimiter=>{
  try {const rows=parseDelimited(input,delimiter);const widths=rows.slice(0,60).map(r=>r.length);const repeated=Math.max(0,...widths.map(w=>w>1?widths.filter(v=>v===w).length:0));
   const recognized=Math.max(0,...rows.slice(0,40).map(r=>Object.keys(autoMapping(uniqueHeaders(r))).length));
   return [{rows,score:recognized*10000+repeated*100+Math.max(0,...widths)}];
  }catch{return [];}
 });
 candidates.sort((a,b)=>b.score-a.score);
 if(!candidates.length)throw new Error('No se pudo leer el CSV. Revisá las comillas y el separador.');
 return candidates[0].rows;
}
const aliases:Partial<Record<Field,string[]>>={
 store:['tienda','local','nombre de tienda','nombre del local','id tienda','nombre de la tienda','restaurante','sucursal','nombre del restaurante','store name','store'],external_id:['numero de pedido','id pedido','id del pedido','pedido','nro de pedido','numero de orden','numero del pedido','codigo de pedido','codigo del pedido','id de pedido','order id','order number'],
 ordered_on:['fecha del pedido','fecha de pedido','fecha','fecha y hora del pedido','fecha y hora de pedido','fecha de creacion','fecha de la orden','order date'],status_label:['estado','estado del pedido','estado de pedido','estado de la orden','order status'],gross:['facturacion bruta','total del pedido','importe del pedido','venta bruta','total parcial'],
 store_discount:['descuento del local','descuentos del local','descuento financiado por usted'],advertising:['publicidad','cargo por publicidad','costes de publicidad'],taxes:['impuestos','impuesto'],commission:['comision pedidosya','comision de pedidosya','comision'],
 online_fee:['comision pagos online','comision por pagos online','comision por pago en linea'],operational_fee:['gastos operativos','costos operativos'],payout:['importe de pago'],cash:['efectivo cobrado','monto en efectivo ya cobrado por el local'],debt:['importe adeudado','monto adeudado a pedidosya'],
 articles:['articulos del pedido'],cancellation_reason:['motivo de cancelacion','motivo de rechazo'],
};
export function autoMapping(headers:string[]):Mapping {
 const result:Mapping={};
 for(const [key,label] of fields){const matches=headers.filter(h=>[normalize(label),...(aliases[key]??[])].includes(normalize(h.replace(/ \[columna [A-Z]+\]$/,''))));if(matches.length===1)result[key]=matches[0];}
 return result;
}
export function columnLetter(index:number):string {
 let n=index+1,s='';while(n>0){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;
}
export function uniqueHeaders(row:string[],width=row.length):string[]{
 const clean=Array.from({length:width},(_,i)=>(row[i]??'').trim());
 const counts=new Map<string,number>();
 for(const h of clean)counts.set(normalize(h),(counts.get(normalize(h))??0)+1);
 const reserved=new Set(clean.filter(Boolean));const used=new Set<string>();
 return clean.map((h,i)=>{
  let name=h;
  if(!h||counts.get(normalize(h))!>1||used.has(h)){const stem=h||'Sin encabezado';name=stem+' [columna '+columnLetter(i)+']';while(reserved.has(name)||used.has(name))name+=' ·';}
  used.add(name);return name;
 });
}
export function suggestHeaderIndex(rows:string[][]):number{
 let best=0,score=-1;
 for(let i=0;i<Math.min(rows.length-1,50);i++){
  const headers=uniqueHeaders(rows[i]),mapping=autoMapping(headers);
  const required=fields.filter(([key,,mandatory])=>mandatory&&mapping[key]).length;
  const n=required*100+Object.keys(mapping).length;
  if(n>score){best=i;score=n;}
 }
 return best;
}
export function prepareReportRows(rows:string[][],headerIndex:number){
 if(!Number.isInteger(headerIndex)||headerIndex<0||headerIndex>=rows.length-1)throw new Error('Elegí la fila que contiene los nombres de las columnas.');
 const data=rows.slice(headerIndex+1).filter(r=>r.some(v=>v.trim()));
 const width=Math.max(rows[headerIndex].length,...data.map(r=>r.length));
 if(!data.length||width>256)throw new Error('El reporte debe contener pedidos y hasta 256 columnas.');
 return {headers:uniqueHeaders(rows[headerIndex],width),data};
}
export function importedPeriod(rows:ImportedRow[]){
 const dates=rows.map(r=>String(r.ordered_on??'')).filter(Boolean).sort();
 if(!dates.length)return null;
 const to=dates[dates.length-1],earliest=dates[0];
 const earliestAllowed=new Date(Date.parse(to)-366*86400000).toISOString().slice(0,10);
 return {from:earliest<earliestAllowed?earliestAllowed:earliest,to,limited:earliest<earliestAllowed};
}
export function parseAmount(value:string):number|null{
 let s=value.trim().replace(/[$\s\u00a0]/g,'');if(!s)return null;
 if(/^\(.*\)$/.test(s))s='-'+s.slice(1,-1);
 if(s.includes(',')){if(!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(s))throw new Error('Importe inválido: '+value);s=s.replace(/\./g,'').replace(',','.');}
 if(!/^-?\d+(?:\.\d{1,2})?$/.test(s))throw new Error('Importe inválido: '+value);
 const n=Number(s);if(!Number.isFinite(n)||Math.abs(n)>=1e12)throw new Error('Importe fuera de rango');
 return n;
}
function dateValue(value:string):string{
 const s=value.trim();let iso='';
 if(/^\d{4}-\d{2}-\d{2}(?:$|[ T])/.test(s))iso=s.slice(0,10);
 else if(/^\d{1,2}[/-]\d{1,2}[/-]\d{4}(?:$| )/.test(s)){const [d,m,y]=s.split(' ')[0].split(/[/-]/);iso=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');}
 else if(/^\d{5}(?:\.\d+)?$/.test(s)){iso=new Date(Date.UTC(1899,11,30)+Math.floor(Number(s))*86400000).toISOString().slice(0,10);}
 if(!iso||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso)throw new Error('Fecha inválida: '+value);
 return iso;
}
function statusValue(value:string):Status{const s=normalize(value);if(['entregado','entregada','delivered','completado','completada'].includes(s))return 'delivered';if(/cancel|rechaz/.test(s))return 'cancelled';return 'other';}
function parseDuration(value:string):number{
 const parts=value.split(':').map(Number);
 if(parts[1]>=60||(parts[2]??0)>=60)throw new Error('Duración inválida: '+value);
 return Math.round((parts[0]*60+parts[1]+(parts[2]??0)/60)*100)/100;
}
const textFields=new Set<Field>(['store','external_id','ordered_on','status_label','cancellation_reason','articles']);
export function buildRows(headers:string[], data:string[][], mapping:Mapping, negativeCharges:boolean, firstDataRow=2):ImportedRow[]{
 if(new Set(headers).size!==headers.length)throw new Error('Hay encabezados repetidos.');
 const assigned=Object.values(mapping).filter(Boolean);
 if(assigned.some(h=>!headers.includes(h!)))throw new Error('Una columna asociada ya no existe. Revisá las equivalencias.');
 if(new Set(assigned).size!==assigned.length)throw new Error('No asignes una misma columna a dos campos.');
 for(const [key,label,required] of fields)if(required&&!mapping[key])throw new Error('Asociá la columna: '+label);
 if(!data.length||data.length>5000)throw new Error('El archivo debe contener entre 1 y 5000 pedidos.');
 const seen=new Set<string>();
 return data.map((line,i)=>{
  try{
   const row={} as ImportedRow;
   for(const [key] of fields){
    if(!mapping[key])continue;
    const value=String(line[headers.indexOf(mapping[key]!)]??'').trim();
    if(textFields.has(key))row[key]=value||null;
    else {const n=['preparation_minutes','delivery_minutes','pickup_delivery_minutes'].includes(key)&&/^\d+:\d{2}(?::\d{2})?$/.test(value)?parseDuration(value):parseAmount(value);row[key]=n!==null&&negativeCharges&&['store_discount','advertising','taxes','commission','online_fee','operational_fee','other_fee','debt'].includes(key)?-n:n;}
   }
   if(!row.store||!row.external_id||!row.status_label)throw new Error('Falta tienda, pedido o estado.');
   if(String(row.store).length>200||String(row.external_id).length>200)throw new Error('Identificador demasiado largo.');
   row.ordered_on=dateValue(String(row.ordered_on??''));
   row.status=statusValue(String(row.status_label));
   for(const key of ['gross','preparation_minutes','delivery_minutes','pickup_delivery_minutes'] as const)if(typeof row[key]==='number'&&Number(row[key])<0)throw new Error('Valor negativo: '+key);
   const id=JSON.stringify([row.store,row.external_id]);if(seen.has(id))throw new Error('Pedido repetido en el archivo.');seen.add(id);
   return row;
  }catch(e){throw new Error('Fila '+(i+firstDataRow)+': '+(e instanceof Error?e.message:'Dato inválido'));}
 });
}


// Verified orderDetails format. Match by header, not position.
export const officialHeaders=['Nombre del local','Nro de pedido','ID de tienda','Tipo de entrega','Forma de pago','Es un pedido Pro','Dirección del restaurante','Estado del pedido','Fecha del pedido','Aceptado en','Lista para retiro','Repartidor cerca del local','Retirado del local el','Entregado el','¿Tiene algún reclamo?','Motivo del reclamo','Cancelado el','Motivo de rechazo','Responsable del rechazo','Total parcial','Tarifa mínima por pedido','Reembolsos a la tienda','Total de cargos al cliente','Impuesto','Comisión por pago en línea','Descuento financiado por usted','Vale financiado por usted','Comisión','Gastos operativos','Costes de publicidad','Tarifa por espera','Total de costes de marketing','Detalles de costes de marketing','Costes de marketing','Tarifa de cancelación evitable','Es pagadero','Ingreso estimado','Monto en efectivo ya cobrado por el local','Monto adeudado a PedidosYa','Importe de pago','Descuento financiado por PedidosYa','Cupón financiado por PedidosYa','Descuento total','Total del cupón','Importe de impuestos','Artículos del pedido'];
export function isOfficialReport(headers:string[]){
 const normalized=headers.map(normalize);
 return officialHeaders.every(h=>normalized.filter(v=>v===normalize(h)).length===1);
}
function timestamp(value:string,today:string,label:string){
 if(!value)return null;
 const match=value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
 if(!match)throw new Error('Fecha y hora no reconocida: '+value);
 const [,day,h,m,s='00']=match;
 dateValue(day);
 if(day>today)throw new Error(label+': '+day+' es una fecha posterior a hoy ('+today+', hora argentina).');
 if(Number(h)>23||Number(m)>59||Number(s)>59)throw new Error('Hora inválida: '+value);
 return day+'T'+h+':'+m+':'+s;
}
function minutes(start:string|null,end:string|null){
 if(!start||!end)return null;
 const n=(Date.parse(end+'Z')-Date.parse(start+'Z'))/60000;
 if(n<0)throw new Error('El fin del evento es anterior al inicio.');
 return Math.round(n*100)/100;
}
export function buildOfficialRows(headers:string[],data:string[][],firstDataRow=2,now=new Date()):ImportedRow[]{
 const today=businessDay(now);
 if(!isOfficialReport(headers))throw new Error('El formato de PedidosYa cambió. Revisá las asociaciones.');
 // Exact source names take precedence over heuristic aliases.
 const officialMap:Mapping={store:'Nombre del local',external_id:'Nro de pedido',ordered_on:'Fecha del pedido',status_label:'Estado del pedido',gross:'Total parcial',store_discount:'Descuento financiado por usted',advertising:'Costes de publicidad',taxes:'Impuesto',commission:'Comisión',online_fee:'Comisión por pago en línea',operational_fee:'Gastos operativos',payout:'Importe de pago',cash:'Monto en efectivo ya cobrado por el local',debt:'Monto adeudado a PedidosYa',cancellation_reason:'Motivo de rechazo',articles:'Artículos del pedido'};
 const positions=new Map(headers.map((h,i)=>[normalize(h),i]));
 for(const k of Object.keys(officialMap) as Field[])officialMap[k]=headers[positions.get(normalize(officialMap[k]!))!];
 const mapped=buildRows(headers,data,officialMap,false,firstDataRow);
 return mapped.map((row,i)=>{
  try{
   const value=(h:string)=>String(data[i][positions.get(normalize(h))!]??'').trim();
   const amount=(h:string)=>parseAmount(value(h));
   const event=(h:string)=>timestamp(value(h),today,h);
   const ordered=event('Fecha del pedido'),accepted=event('Aceptado en'),ready=event('Lista para retiro'),picked=event('Retirado del local el'),delivered=event('Entregado el');
   const discount=amount('Descuento financiado por usted'),voucher=amount('Vale financiado por usted');
   const other=['Tarifa por espera','Total de costes de marketing','Tarifa de cancelación evitable'].map(amount);
   row.store_discount=discount===null||voucher===null?null:Math.round((discount+voucher)*100)/100;
   row.other_fee=other.some(n=>n===null)?null:Math.round(other.reduce<number>((s,n)=>s+(n??0),0)*100)/100;
   row.preparation_minutes=minutes(accepted,ready);
   row.delivery_minutes=minutes(ordered,delivered);
   row.pickup_delivery_minutes=minutes(picked,delivered);
   row.platform_income=amount('Ingreso estimado');
   row.order_hour=ordered?Number(ordered.slice(11,13)):null;
   row.platform_details={store_id:value('ID de tienda'),payment_method:value('Forma de pago'),delivery_type:value('Tipo de entrega'),ordered_at:ordered,accepted_at:accepted,ready_at:ready,picked_at:picked,delivered_at:delivered,cancelled_at:event('Cancelado el'),courier_near_at:event('Repartidor cerca del local'),rejection_owner:value('Responsable del rechazo'),claim:value('¿Tiene algún reclamo?'),claim_reason:value('Motivo del reclamo'),minimum_fee:amount('Tarifa mínima por pedido'),refunds:amount('Reembolsos a la tienda'),customer_charges:amount('Total de cargos al cliente'),platform_discount:amount('Descuento financiado por PedidosYa'),platform_coupon:amount('Cupón financiado por PedidosYa'),store_voucher:voucher,store_discount_only:discount,wait_fee:amount('Tarifa por espera'),marketing_total:amount('Total de costes de marketing'),avoidable_cancel_fee:amount('Tarifa de cancelación evitable'),marketing_detail:value('Detalles de costes de marketing'),marketing_cost:amount('Costes de marketing'),payable:value('Es pagadero'),pro:value('Es un pedido Pro'),total_discount:amount('Descuento total'),total_coupon:amount('Total del cupón'),additional_tax:amount('Importe de impuestos')};
   return row;
  }catch(e){throw new Error('Fila '+(i+firstDataRow)+': '+(e instanceof Error?e.message:'Dato inválido'));}
 });
}

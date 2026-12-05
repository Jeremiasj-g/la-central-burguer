import { fields, type Field, type ImportedRow, type Mapping, type Status } from '../types/pedidosya.types';

export function normalize(value:string) {return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
export function parseCsv(text:string):string[][] {
 const input=text.replace(/^\uFEFF/,'');
 const head=input.split(/\r?\n/,1)[0];
 const delimiter=head.includes(';')?';':head.includes('\t')?'\t':',';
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
const aliases:Partial<Record<Field,string[]>>={
 store:['tienda','local','nombre de tienda','nombre del local','id tienda'],external_id:['numero de pedido','id pedido','id del pedido','pedido','nro de pedido','numero de orden'],
 ordered_on:['fecha del pedido','fecha de pedido','fecha','fecha y hora del pedido'],status_label:['estado','estado del pedido'],gross:['facturacion bruta','total del pedido','importe del pedido','venta bruta'],
 store_discount:['descuento del local','descuentos del local'],advertising:['publicidad','cargo por publicidad'],taxes:['impuestos'],commission:['comision pedidosya','comision de pedidosya'],
 online_fee:['comision pagos online','comision por pagos online'],operational_fee:['gastos operativos','costos operativos'],payout:['importe de pago'],cash:['efectivo cobrado'],debt:['importe adeudado'],
 articles:['articulos del pedido'],cancellation_reason:['motivo de cancelacion'],
};
export function autoMapping(headers:string[]):Mapping {
 const result:Mapping={};
 for(const [key,label] of fields){const match=headers.find(h=>[normalize(label),...(aliases[key]??[])].includes(normalize(h)));if(match)result[key]=match;}
 return result;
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
const textFields=new Set<Field>(['store','external_id','ordered_on','status_label','cancellation_reason','articles']);
export function buildRows(headers:string[], data:string[][], mapping:Mapping, negativeCharges:boolean):ImportedRow[]{
 if(new Set(headers).size!==headers.length)throw new Error('Hay encabezados repetidos.');
 const assigned=Object.values(mapping).filter(Boolean);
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
    else {const n=parseAmount(value);row[key]=n!==null&&negativeCharges&&['store_discount','advertising','taxes','commission','online_fee','operational_fee','other_fee','debt'].includes(key)?-n:n;}
   }
   if(!row.store||!row.external_id||!row.status_label)throw new Error('Falta tienda, pedido o estado.');
   if(String(row.store).length>200||String(row.external_id).length>200)throw new Error('Identificador demasiado largo.');
   row.ordered_on=dateValue(String(row.ordered_on??''));
   row.status=statusValue(String(row.status_label));
   for(const key of ['gross','preparation_minutes','delivery_minutes','pickup_delivery_minutes'] as const)if(typeof row[key]==='number'&&Number(row[key])<0)throw new Error('Valor negativo: '+key);
   const id=JSON.stringify([row.store,row.external_id]);if(seen.has(id))throw new Error('Pedido repetido en el archivo.');seen.add(id);
   return row;
  }catch(e){throw new Error('Fila '+(i+2)+': '+(e instanceof Error?e.message:'Dato inválido'));}
 });
}

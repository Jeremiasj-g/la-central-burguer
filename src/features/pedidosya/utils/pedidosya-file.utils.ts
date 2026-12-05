import { parseCsv } from './pedidosya-import.utils';

// Read standard unencrypted XLSX ZIP/XML in the browser. No external upload or runtime dependency.
const MAX=20*1024*1024;
const decode=new TextDecoder('utf-8',{fatal:true});
function xml(text:string){const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw new Error('XML de Excel inválido.');return doc;}
function nodes(root:Document|Element,name:string){return Array.from(root.getElementsByTagNameNS('*',name));}
async function readXlsx(file:File):Promise<string[][]>{
 const bytes=new Uint8Array(await file.arrayBuffer());const view=new DataView(bytes.buffer);let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===bytes.length){end=i;break;}
 if(end<0)throw new Error('El archivo XLSX no es válido.');
 const count=view.getUint16(end+10,true);let cursor=view.getUint32(end+16,true);const entries=new Map<string,{method:number;size:number;offset:number;expanded:number}>();let total=0;
 for(let i=0;i<count;i++){
  if(cursor+46>bytes.length||view.getUint32(cursor,true)!==0x02014b50)throw new Error('Índice ZIP inválido.');
  const flags=view.getUint16(cursor+8,true),method=view.getUint16(cursor+10,true),size=view.getUint32(cursor+20,true),expanded=view.getUint32(cursor+24,true),nameLen=view.getUint16(cursor+28,true),extra=view.getUint16(cursor+30,true),comment=view.getUint16(cursor+32,true),offset=view.getUint32(cursor+42,true);
  if(flags&1||expanded>MAX||cursor+46+nameLen+extra+comment>bytes.length)throw new Error('Excel protegido o demasiado grande.');
  total+=expanded;if(total>MAX*3)throw new Error('El Excel descomprimido supera el límite.');
  entries.set(decode.decode(bytes.slice(cursor+46,cursor+46+nameLen)),{method,size,offset,expanded});cursor+=46+nameLen+extra+comment;
 }
 async function read(name:string){
  const e=entries.get(name);if(!e)return null;
  if(e.offset+30>bytes.length||view.getUint32(e.offset,true)!==0x04034b50)throw new Error('Entrada ZIP inválida.');
  const start=e.offset+30+view.getUint16(e.offset+26,true)+view.getUint16(e.offset+28,true);
  if(start+e.size>bytes.length)throw new Error('Entrada ZIP incompleta.');
  const content=bytes.slice(start,start+e.size);
  if(e.method===0){if(content.length!==e.expanded)throw new Error('Entrada ZIP incompleta.');return decode.decode(content);}
  if(e.method!==8)throw new Error('Compresión Excel no compatible.');
  const stream=new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw' as CompressionFormat));
  const reader=stream.getReader();const parts:Uint8Array[]=[];let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>e.expanded||length>MAX)throw new Error('Excel demasiado grande.');parts.push(value);}}finally{await reader.cancel();}
  if(length!==e.expanded)throw new Error('Entrada Excel incompleta.');
  const out=new Uint8Array(length);let position=0;for(const part of parts){out.set(part,position);position+=part.length;}return decode.decode(out);
 }
 const workbook=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels');
 if(!workbook||!rels)throw new Error('No se encontró el libro de Excel.');
 const wb=xml(workbook);
 if(nodes(wb,'workbookPr').some(n=>['1','true'].includes(n.getAttribute('date1904')??'')))throw new Error('Excel con calendario 1904: exportalo a CSV.');
 const sheet=nodes(wb,'sheet')[0];if(!sheet)throw new Error('No hay hojas en el Excel.');
 const rid=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')??sheet.getAttribute('r:id');
 const target=nodes(xml(rels),'Relationship').find(r=>r.getAttribute('Id')===rid)?.getAttribute('Target');
 if(!target||target.includes('..'))throw new Error('No se encontró la primera hoja.');
 const sheetText=await read(target.startsWith('/')?target.slice(1):'xl/'+target);
 if(!sheetText)throw new Error('No se pudo leer la primera hoja.');
 const ss=await read('xl/sharedStrings.xml');const shared=ss?nodes(xml(ss),'si').map(n=>nodes(n,'t').map(t=>t.textContent??'').join('')):[];
 return nodes(xml(sheetText),'row').map(row=>{
  const result:string[]=[];
  for(const c of nodes(row,'c')){
   const letters=c.getAttribute('r')?.match(/^[A-Z]+/)?.[0];if(!letters)continue;
   const index=[...letters].reduce((n,l)=>n*26+l.charCodeAt(0)-64,0)-1;if(index>255)throw new Error('Máximo 256 columnas.');
   const v=nodes(c,'v')[0]?.textContent??'', type=c.getAttribute('t');
   if(type==='e')throw new Error('El Excel contiene celdas con errores.');
   result[index]=type==='s'?shared[Number(v)]??'':type==='inlineStr'?nodes(c,'t').map(t=>t.textContent??'').join(''):v;
  }
  return Array.from(result,v=>v??'');
 }).filter(r=>r.some(v=>v.trim()));
}
export async function readReportFile(file:File){
 if(!file.size||file.size>MAX)throw new Error('Seleccioná un archivo de hasta 20 MB.');
 const rows=/\.xlsx$/i.test(file.name)?await readXlsx(file):/\.csv$/i.test(file.name)?parseCsv(await file.text()):(()=>{throw new Error('Usá un archivo XLSX o CSV UTF-8.');})();
 if(rows.length<2)throw new Error('El archivo no contiene pedidos.');
 const headers=rows[0].map(v=>v.trim());if(headers.length>256||headers.some(v=>!v)||new Set(headers).size!==headers.length)throw new Error('La primera fila debe contener encabezados únicos y sin espacios vacíos.');
 return {headers,data:rows.slice(1)};
}

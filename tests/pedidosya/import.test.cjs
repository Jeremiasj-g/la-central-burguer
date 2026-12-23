const { test }=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const previous=Module._extensions['.ts'];
Module._extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);
const {parseCsv,parseAmount,buildRows,autoMapping,uniqueHeaders,suggestHeaderIndex,prepareReportRows,importedPeriod,isOfficialReport,buildOfficialRows,officialHeaders}=require(path.resolve(__dirname,'../../src/features/pedidosya/utils/pedidosya-import.utils.ts'));
const {officialNet,combineFinance,financeRanges,combinedFinancialNet}=require(path.resolve(__dirname,'../../src/features/pedidosya/utils/pedidosya-finance.utils.ts'));
if(previous)Module._extensions['.ts']=previous;else delete Module._extensions['.ts'];
test('CSV con coma decimal y descripción entre comillas',()=>assert.deepEqual(parseCsv('Tienda;Pedido;Monto;Artículos\r\nLocal;001;1.250,50;"Burger; papas"\r\n'),[['Tienda','Pedido','Monto','Artículos'],['Local','001','1.250,50','Burger; papas']]));
test('Importes locales y faltantes',()=>{assert.equal(parseAmount('$ 1.250,50'),1250.5);assert.equal(parseAmount(''),null);assert.equal(parseAmount('(20,50)'),-20.5);assert.throws(()=>parseAmount('12abc'));});
const headers=['Tienda','Número de pedido','Fecha del pedido','Estado','Facturación bruta','Descuento del local'];
const line=['Local','001','04/12/2026','Entregado','2.000,00','-500'];
test('Conservar identificador y normalizar fecha y cargos sin inventar columnas',()=>{const [r]=buildRows(headers,[line],autoMapping(headers),true);assert.equal(r.external_id,'001');assert.equal(r.ordered_on,'2026-12-04');assert.equal(r.store_discount,500);assert.equal(r.gross,2000);assert.equal(r.status,'delivered');assert.equal('taxes' in r,false);});
test('Duplicados dentro de archivo y fechas inválidas',()=>{assert.throws(()=>buildRows(headers,[line,line],autoMapping(headers),false),/repetido/);assert.throws(()=>buildRows(headers,[[...line.slice(0,2),'31/02/2026',...line.slice(3)]],autoMapping(headers),false),/Fecha inválida/);});

test('Detecta encabezados después de título y tolera columnas vacías y repetidas',()=>{
 const rows=[['Reporte PedidosYa'],['Tienda','Número de pedido','','Estado','Fecha del pedido','Comisión PedidosYa','Comisión PedidosYa'],['Local','001','dato','Entregado','04/12/2026','100','200']];
 assert.equal(suggestHeaderIndex(rows),1);
 const p=prepareReportRows(rows,1);
 assert.equal(p.headers.length,7);
 assert.equal(new Set(p.headers).size,7);
 assert.equal(autoMapping(p.headers).commission,undefined);
 const mapping={...autoMapping(p.headers),commission:p.headers[6]};
 const [row]=buildRows(p.headers,p.data,mapping,false,3);
 assert.equal(row.commission,200);assert.equal(row.external_id,'001');
});
test('CSV con título antes de los encabezados y coma decimal',()=>{
 const rows=parseCsv('Reporte\nTienda;Número de pedido;Fecha del pedido;Estado;Facturación bruta\nLocal;001;04/12/2026;Entregado;1.500,50');
 assert.equal(suggestHeaderIndex(rows),1);
 const p=prepareReportRows(rows,1);assert.equal(buildRows(p.headers,p.data,autoMapping(p.headers),false)[0].gross,1500.5);
});
test('La fecha activa después de importar coincide con el reporte, no con el mes actual',()=>{
 const p=importedPeriod([{ordered_on:'2026-11-03',status:'delivered'},{ordered_on:'2026-11-29',status:'delivered'}]);
 assert.deepEqual(p,{from:'2026-11-03',to:'2026-11-29',limited:false});
});
test('Seleccionar otra columna de encabezados repetidos conserva su posición',()=>{
 assert.deepEqual(uniqueHeaders(['A','','A']),['A [columna A]','Sin encabezado [columna B]','A [columna C]']);
});

test('Formato oficial: encabezados, importes y tiempos cruzando medianoche',()=>{
 const headers=officialHeaders;
 const line=['Local','001','123','Delivery','Pago online','No','','Entregado','2026-11-30 23:59','2026-11-30 23:59','2026-12-01 00:14','','2026-12-01 00:14','2026-12-01 00:27','No','','','','','13700','0','0','0','100','200','1000','50','300','0','500','0','0','','0','0','','11550','0','0','11550','0','0','1000','50','0','1 Burger'];
 assert.equal(isOfficialReport(headers),true);
 assert.equal(suggestHeaderIndex([['Metadatos'],headers,line]),1);
 const [row]=buildOfficialRows(headers,[line],3);
 assert.equal(row.gross,13700);assert.equal(row.store_discount,1050);assert.equal(row.platform_income,11550);
 assert.equal(row.preparation_minutes,15);assert.equal(row.delivery_minutes,28);assert.equal(row.pickup_delivery_minutes,13);
 assert.equal(row.order_hour,23);
 line[10]='';assert.equal(buildOfficialRows(headers,[line])[0].preparation_minutes,null);
});

test('Neto oficial: entregados de diciembre más cargo por cancelación, sin deducir dos veces',()=>{
 const delivered={total:7,platform_count:7,platform_income:61069.20,gross_count:7,delivered:7,gross:151400};
 const cancelled={total:1,platform_count:1,platform_income:-414.43,gross_count:0,delivered:0,gross:null};
 const december=combineFinance([delivered,cancelled],'2026-12-01');
 assert.equal(december.net,60654.77);
 assert.equal(december.gross,151400);
 assert.equal(combinedFinancialNet(500000,december.net),560654.77);
 assert.equal(combineFinance([delivered,cancelled,{total:4,platform_count:4,platform_income:17892.01,gross_count:4,delivered:4,gross:61900}],null).net,78546.78);
});
test('Neto incompleto no se suma ni se presenta como cero',()=>{
 assert.equal(officialNet({total:1,platform_count:0,platform_income:null}),null);
 assert.equal(officialNet({total:0,platform_count:0,platform_income:null}),0);
 assert.equal(combinedFinancialNet(100,null),null);
 assert.equal(combinedFinancialNet(100,0),100);
 assert.equal(combineFinance([{total:2,platform_count:1,platform_income:100,gross_count:1,delivered:2,gross:100}],null).net,null);
});
test('Histórico divide períodos inclusivos sin solapamiento',()=>{
 assert.deepEqual(financeRanges('2024-01-01','2025-01-04'),[{from:'2024-01-01',to:'2025-01-01'},{from:'2025-01-02',to:'2025-01-04'}]);
 assert.deepEqual(financeRanges('2026-12-01','2026-12-01'),[{from:'2026-12-01',to:'2026-12-01'}]);
});

test('Fechas futuras del reporte oficial se rechazan según el día argentino, incluida la medianoche UTC',()=>{
 const now=new Date('2026-12-23T02:59:59Z'); // Aún es 22/12 en Argentina.
 const makeRow=(day)=>{
  const row=officialHeaders.map(()=> '');
  const set=(key,value)=>row[officialHeaders.indexOf(key)]=value;
  set('Nombre del local','Local');set('Nro de pedido','123');set('ID de tienda','1');
  set('Estado del pedido','Entregado');set('Fecha del pedido',day+' 12:00:00');
  return row;
 };
 assert.equal(buildOfficialRows(officialHeaders,[makeRow('2026-12-21')],2,now)[0].ordered_on,'2026-12-21');
 assert.equal(buildOfficialRows(officialHeaders,[makeRow('2026-12-22')],2,now)[0].ordered_on,'2026-12-22');
 assert.throws(()=>buildOfficialRows(officialHeaders,[makeRow('2026-12-23')],8,now),/Fila 8: Fecha del pedido.*posterior a hoy/);
 assert.equal(buildOfficialRows(officialHeaders,[makeRow('2026-12-23')],2,new Date('2026-12-23T03:00:00Z'))[0].ordered_on,'2026-12-23');
 for(const event of ['Aceptado en','Lista para retiro','Repartidor cerca del local','Retirado del local el','Entregado el','Cancelado el']){
  const row=makeRow('2026-12-22');
  row[officialHeaders.indexOf(event)]='2026-12-23 01:00:00';
  assert.throws(()=>buildOfficialRows(officialHeaders,[row],3,now),/Fila 3: .*posterior a hoy/);
 }
 const row=makeRow('2026-12-22');
 row[officialHeaders.indexOf('Ingreso estimado')]='0';
 assert.equal(buildOfficialRows(officialHeaders,[row],2,now)[0].platform_income,0);
 row[officialHeaders.indexOf('Ingreso estimado')]='';
 assert.equal(buildOfficialRows(officialHeaders,[row],2,now)[0].platform_income,null);
});

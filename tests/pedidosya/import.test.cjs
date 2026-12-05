const { test }=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const previous=Module._extensions['.ts'];
Module._extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);
const {parseCsv,parseAmount,buildRows,autoMapping,uniqueHeaders,suggestHeaderIndex,prepareReportRows,importedPeriod,isOfficialReport,buildOfficialRows,officialHeaders}=require(path.resolve(__dirname,'../../src/features/pedidosya/utils/pedidosya-import.utils.ts'));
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

/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const base='src/features/asistente/visualizations/';
const tableModule=loadSource(base+'visualization-table.ts');
const {summaryMetrics,tableForPart,selectRows,paginateRows}=tableModule;
const exportModule=loadSource(base+'visualization-export.ts',{'./visualization-table':tableModule});
const {csvCell,resultCsv,resultFilename}=exportModule;
const data={source:'synthetic-business-v2 · escenario ficticio',from:'2026-12-01',to:'2026-12-18',currency:'ARS'};
const summary={type:'sales-summary',invocation:1,data:{...data,kind:'summary',classification:'synthetic',grossAmountArs:79500,validOrders:3,cancelledOrders:1,linkedCustomers:3,unlinkedOrders:0}};
const products={type:'product-sales',invocation:2,query:{groupBy:'product',sortBy:'revenue',limit:3},data:{...data,totalGroups:6,criteria:'Snapshot histórico',rows:[
 {name:'Clásica',units:3,revenue:19500,grossMargin:12000,missingCostRows:0},
 {name:'Combo',units:2,revenue:20000,grossMargin:null,missingCostRows:1},
 {name:'Papas',units:4,revenue:11000,grossMargin:-12.5,missingCostRows:0},
]}};
test('KPIs de resumen: denominadores correctos y moneda, sin inventar valor si no hay pedidos',()=>{
 const metrics=summaryMetrics(summary.data);
 assert.deepEqual(metrics.map(m=>m.value),[79500,3,26500,1,25,3,0]);
 const zero=summaryMetrics({...summary.data,grossAmountArs:0,validOrders:0,cancelledOrders:0,linkedCustomers:0});
 assert.equal(zero[2].value,null);assert.equal(zero[4].value,null);
 const cancelled=summaryMetrics({...summary.data,validOrders:0,grossAmountArs:0,cancelledOrders:2});
 assert.equal(cancelled[2].value,null);assert.equal(cancelled[4].value,100);
 assert.equal(summaryMetrics({...summary.data,grossAmountArs:100})[2].value,33.33);
 assert.equal(tableForPart(summary).rows[4][2],'%');
});
test('tablas usan todos los campos originales: ranking, pedidos, productos y categoría',()=>{
 const rank=tableForPart({type:'customer-ranking',data:{...data,matchingCustomers:9,rows:[{customer:'Cliente 1',amountArs:123,orderCount:2}]}});
 assert.deepEqual(rank.rows,[['Cliente 1',123,2]]);assert.equal(rank.totalRows,9);
 const orders=tableForPart({type:'order-groups',query:{groupBy:'month'},data:{...data,totalGroups:1,rows:[{label:'2026-12',orders:4,amount:79500,cancelled:1}]}});
 assert.deepEqual(orders.rows,[['2026-12',4,79500,1]]);assert.equal(orders.columns[0].label,'Mes');
 const p=tableForPart(products);assert.equal(p.totalRows,6);assert.deepEqual(p.rows[1],['Combo',2,20000,null,1]);assert.equal(p.rows[2][3],-12.5);
 assert.equal(tableForPart({...products,query:{...products.query,groupBy:'category'}}).columns[0].label,'Categoría');
});
test('búsqueda sin tildes, orden numérico estable, nulos al final, sin modificar originales',()=>{
 const table=tableForPart(products);
 assert.deepEqual(selectRows(table,'  CLASICA ',null),[table.rows[0]]);
 assert.deepEqual(selectRows(table,'', {column:3,direction:'asc'}).map(r=>r[0]),['Papas','Clásica','Combo']);
 assert.deepEqual(selectRows(table,'', {column:3,direction:'desc'}).map(r=>r[0]),['Clásica','Papas','Combo']);
 assert.deepEqual(selectRows(table,'a', {column:2,direction:'desc'}).map(r=>r[0]),['Clásica','Papas']);
 assert.deepEqual(selectRows(table,'inexistente',null),[]);
 assert.deepEqual(table.rows.map(r=>r[0]),['Clásica','Combo','Papas']);
 const ties={...table,rows:[['B',1],['A',1],['C',0]]};
 assert.deepEqual(selectRows(ties,'',{column:1,direction:'asc'}).map(r=>r[0]),['C','B','A']);
});
test('paginación corrige página inválida y respeta conjunto filtrado',()=>{
 const rows=Array.from({length:12},(_,i)=>['Fila '+i,i]);
 assert.deepEqual(paginateRows(rows,9,5),{page:3,rows:rows.slice(10)});
 assert.deepEqual(paginateRows([],4,5),{page:1,rows:[]});
 assert.equal(paginateRows(rows,-2,5).page,1);
});
test('CSV conserva metadatos, decimales, margen negativo y nulo; exporta todos los filtrados, no una página',()=>{
 const table=tableForPart(products),selected=selectRows(table,'',{column:3,direction:'asc'});
 const csv=resultCsv(products,table,selected);
 assert.ok(csv.startsWith('\uFEFF'));
 const lines=csv.slice(1).split('\r\n');
 assert.equal(lines.length,4);assert.match(lines[0],/Registros exportados/);
 assert.match(lines[1],/escenario ficticio.*2026-12-01.*2026-12-18.*;6;3;3;"Papas";4;11000;-12,5;0$/);
 assert.match(lines[3],/;"Combo";2;20000;;1$/);
 const filteredCsv=resultCsv(products,table,selectRows(table,'clasica',null),{search:'clasica',sort:{column:2,direction:'desc'}});
 assert.equal(filteredCsv.split('\r\n').length,2);assert.match(filteredCsv,/"clasica";"Facturación sin envío \(ARS\) descendente";6;3;1;/);
 assert.equal(resultFilename(products),'central-assistant-demo-product-sales-2026-12-01-2026-12-18-2.csv');
 assert.match(resultCsv(summary,tableForPart(summary),tableForPart(summary).rows),/"Tasa de cancelación";25;"%"/);
});
test('texto potencialmente interpretable como fórmula se neutraliza; se escapan separadores y comillas',()=>{
 for(const value of ['=1+1',' +1','-1','@SUM(1)','\t=1','\rtext','＝1','\uFEFF=1','\u200B+1']){
  assert.ok(csvCell(value).startsWith('"\''),value);
 }
 assert.equal(csvCell(-12.5),'-12,5');assert.equal(csvCell(null),'');
 assert.equal(csvCell('Nombre;"A"'),'"Nombre;""A"""');
});
test('render inicial de tabla usa encabezados ordenables, campos completos, búsqueda y exportación',()=>{
 const React=require('react');
 const {renderToStaticMarkup}=require('react-dom/server');
 const cn=loadSource('src/shared/utils/cn.ts');
 const button=loadSource('src/shared/components/ui/Button.tsx',{'@/shared/utils/cn':cn});
 const pagination=loadSource('src/shared/components/ui/TablePagination.tsx');
 const exportComponent=loadSource('src/features/asistente/components/AssistantResultExport.tsx',{
  '@/shared/components/ui/Button':button,'../visualizations/visualization-export':exportModule
 });
 const component=loadSource('src/features/asistente/components/AssistantResultTable.tsx',{
  '@/shared/components/ui/TablePagination':pagination,'@/shared/utils/format.utils':loadSource('src/shared/utils/format.utils.ts'),
  '../visualizations/visualization-table':tableModule,'./AssistantResultExport':exportComponent
 });
 const render=part=>renderToStaticMarkup(React.createElement(component.AssistantResultTable,{part}));
 const html=render(products);
 assert.match(html,/aria-sort="none"/);assert.match(html,/Buscar en la tabla/);assert.match(html,/Descargar CSV \(3\)/);
 assert.match(html,/No informado/);assert.match(html,/Margen bruto/);assert.match(html,/Filas sin costo/);assert.match(html,/Página siguiente/);
 const empty=render({...products,data:{...products.data,totalGroups:0,rows:[]}});
 assert.match(empty,/No hay registros/);assert.match(empty,/disabled="".*Descargar CSV \(0\)/);
});

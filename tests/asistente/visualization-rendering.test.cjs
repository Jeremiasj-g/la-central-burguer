/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const base='src/features/asistente/visualizations/';
const table=loadSource(base+'visualization-table.ts');
const {viewForPart,chartDomain}=loadSource(base+'visualization-view.ts',{'./visualization-table':table});
const {reconcileVisualizations,visualizationsForTurn}=loadSource(base+'visualization-session.ts');
const period={from:'2026-10-01',to:'2026-12-18'};
const data={...period,currency:'ARS',source:'synthetic-business-v2 · escenario ficticio'};
const summary={type:'sales-summary',invocation:1,data:{...data,kind:'summary',classification:'synthetic',grossAmountArs:79500,validOrders:3,cancelledOrders:1,linkedCustomers:3,unlinkedOrders:0}};
const received={answer:'Verificado',envelope:{version:1,parts:[summary]}};
const turn={conversationId:'c1',assistantMessageId:'a1',question:'Consulta'};
const chat={id:'c1',tailId:'a1',question:'Consulta',answer:received.answer,origin:'synthetic-agent',previous:[]};
function groups(rows,totalGroups=rows.length,query={}){
 return {type:'order-groups',invocation:1,query:{groupBy:'month',status:'valid',deliveryMethod:'all',sortBy:'period',limit:50,...query},data:{...data,totalGroups,criteria:'Ensayo',rows:rows.map(([label,amount])=>({label,amount,orders:1,cancelled:0}))}};
}
test('resumen conserva cifras verificadas y no confunde cancelados con válidos',()=>{
 const view=viewForPart(summary);
 assert.equal(view.kind,'summary');
 assert.deepEqual(view.metrics.map(m=>m.value),[79500,3,26500,1,25,3,0]);
});
test('serie temporal ordena el tiempo real sin rellenar períodos ausentes',()=>{
 const view=viewForPart(groups([['2026-12',79500],['2026-10',12000]]));
 assert.equal(view.kind,'line');
 assert.deepEqual(view.points.map(p=>p.label),['2026-10','2026-12']);
 assert.equal(view.points[1].time-view.points[0].time,61*86400000);
 assert.deepEqual(view.points.map(p=>p.value),[12000,79500]);
});
test('agrupación parcial o fecha inválida no se convierte en serie temporal',()=>{
 assert.equal(viewForPart(groups([['2026-10',12000],['2026-12',79500]],3)).kind,'bar');
 assert.equal(viewForPart(groups([['2026-13',12000],['2026-12',79500]])).kind,'bar');
});
test('ranking acota gráfico, conserva filas y no extrapola datos',()=>{
 const rows=Array.from({length:20},(_,i)=>({customer:'Cliente '+i,amountArs:100-i,orderCount:i}));
 const view=viewForPart({type:'customer-ranking',invocation:1,data:{...data,metric:'orders',matchingCustomers:26,limit:20,rows}});
 assert.equal(view.points.length,12);assert.equal(view.rows.length,20);assert.equal(view.totalRows,26);
 assert.equal(view.unit,'count');assert.equal(view.points[4].value,4);
});
test('margen negativo y desconocido se conservan, eje de barras incluye cero',()=>{
 const view=viewForPart({type:'product-sales',invocation:1,query:{groupBy:'product',sortBy:'grossMargin',limit:10},data:{...data,totalGroups:2,rows:[{name:'A',grossMargin:-30},{name:'B',grossMargin:null}]}});
 assert.deepEqual(view.points.map(p=>p.value),[-30,null]);
 assert.deepEqual(chartDomain(view.points),[-30,0]);
 assert.deepEqual(chartDomain([{label:'C',value:0}]),[0,1]);
 assert.deepEqual(chartDomain([{label:'C',value:12}]),[0,12]);
 assert.equal(viewForPart(groups([])).rows.length,0);
});
test('sesión asocia partes sólo a respuesta confirmada idéntica del agente ficticio',()=>{
 const session=reconcileVisualizations({},chat,turn,received);
 assert.deepEqual(visualizationsForTurn(session,'c1','a1',chat),received.envelope);
 for(const changes of [{origin:'private'},{origin:'business'},{error:'Error'},{pending:true},{privateOnly:true},{tailId:'otro'},{answer:'distinto'},{question:'otra'}]){
  assert.deepEqual(reconcileVisualizations({}, {...chat,...changes},turn,received),{});
 }
 assert.equal(visualizationsForTurn(session,'c2','a1',chat),undefined);
 assert.equal(visualizationsForTurn(session,'c1','a1',{...chat,answer:'otro'}),undefined);
});
test('continuación conserva sólo mensajes anteriores confirmados; editar y revocar elimina resultados obsoletos',()=>{
 const first=reconcileVisualizations({},chat,turn,received);
 const secondTurn={...turn,assistantMessageId:'a2',question:'Segunda'};
 const second={...chat,tailId:'a2',question:'Segunda',previous:[{...chat,assistantMessageId:'a1'}]};
 const next=reconcileVisualizations(first,second,secondTurn,received);
 assert.deepEqual(Object.keys(next),['a1','a2']);
 const replaced={...second,previous:[]};
 assert.deepEqual(Object.keys(reconcileVisualizations(next,replaced,secondTurn,received)),['a2']);
 assert.deepEqual(reconcileVisualizations(next,{...second,privateOnly:true},secondTurn,received),{});
});

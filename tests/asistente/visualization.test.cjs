/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const schema=loadSource('src/features/asistente/visualizations/visualization.schema.ts');
const server=loadSource('src/features/asistente/visualizations/visualization.server.ts',{'server-only':{},'./visualization.schema':schema});
const period={from:'2026-12-01',to:'2026-12-18'};
const meta={...period,source:'synthetic-business-v2 · escenario ficticio',currency:'ARS'};
const summary={...meta,kind:'summary',classification:'synthetic',grossAmountArs:79500,validOrders:3,cancelledOrders:1,linkedCustomers:3,unlinkedOrders:0};
const req={type:'sales-summary',input:period};
test('contrato rechaza orígenes ajenos, campos arbitrarios, períodos inválidos y números no finitos',()=>{
 assert.ok(server.buildVisualization(req,summary,1));
 for(const changes of [{source:'orders-v1'},{classification:'private'},{html:'<script>'},{grossAmountArs:NaN},{grossAmountArs:-1},{validOrders:1.5},{from:'2026-02-30'},{to:'2026-12-01'},{linkedCustomers:4}]){
  assert.equal(server.buildVisualization(req,{...summary,...changes},1),null);
 }
 assert.equal(server.buildVisualization(req,summary,7),null);
});
test('margen desconocido permanece null y no permite cero ficticio; admite margen negativo',()=>{
 const request={type:'product-sales',input:{...period,groupBy:'product',sortBy:'revenue',limit:10}};
 const data={...meta,totalGroups:1,criteria:'Ejercicio ficticio',rows:[{name:'Ejemplo',units:2,revenue:100,grossMargin:null,missingCostRows:1}]};
 assert.equal(server.buildVisualization(request,data,1).data.rows[0].grossMargin,null);
 assert.equal(server.buildVisualization(request,{...data,rows:[{...data.rows[0],grossMargin:0}]},1),null);
 assert.ok(server.buildVisualization(request,{...data,rows:[{...data.rows[0],grossMargin:-20,missingCostRows:0}]},1));
 assert.equal(server.buildVisualization(request,{...data,totalGroups:2},1),null);
 assert.ok(server.buildVisualization(request,{...data,totalGroups:0,rows:[]},1));
});
test('envelope versionado ordena por invocación y rechaza duplicados, exceso o versión ajena',()=>{
 const first=server.buildVisualization(req,summary,1),second=server.buildVisualization(req,summary,2);
 assert.deepEqual(server.buildVisualizationEnvelope([second,first]).parts,[first,second]);
 assert.equal(server.buildVisualizationEnvelope([first,first]),null);
 assert.equal(server.buildVisualizationEnvelope([]),null);
 assert.equal(schema.visualizationEnvelopeSchema.safeParse({version:2,parts:[first]}).success,false);
});

test('servidor y cliente comparten el límite de bytes del evento',()=>{
 const request={type:'order-groups',input:{...period,groupBy:'source',status:'valid',deliveryMethod:'all',sortBy:'amount',limit:50}};
 const data={...meta,totalGroups:50,criteria:'Ensayo',rows:Array.from({length:50},(_,i)=>({label:'é'.repeat(290)+i,orders:1,amount:1,cancelled:0}))};
 const parts=Array.from({length:6},(_,i)=>server.buildVisualization(request,data,i+1));
 assert.ok(parts.every(Boolean));
 assert.ok(schema.visualizationEnvelopeSchema.safeParse({version:1,parts}).success);
 assert.equal(schema.parseVisualizationEnvelope({version:1,parts}),null);
 assert.equal(server.buildVisualizationEnvelope(parts),null);
});

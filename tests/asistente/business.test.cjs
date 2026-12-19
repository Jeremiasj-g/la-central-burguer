/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const origin=loadSource('src/features/asistente/business/business-origin.ts');
const schema=loadSource('src/features/asistente/private/private-metrics.schema.ts');
const analytics=loadSource('src/features/asistente/business/business-analytics.ts',{'../private/private-metrics.schema':schema});
const fixture=loadSource('src/features/asistente/business/synthetic-catalog.server.ts',{'server-only':{},'./business-analytics':analytics});
const visualSchema=loadSource('src/features/asistente/visualizations/visualization.schema.ts');
const visualServer=loadSource('src/features/asistente/visualizations/visualization.server.ts',{'server-only':{},'./visualization.schema':visualSchema});
const registry=loadSource('src/features/asistente/business/business-tools.server.ts',{'server-only':{},'./business-origin':origin,'./business-analytics':analytics,'./synthetic-catalog.server':fixture,'../private/private-metrics.schema':schema,'../visualizations/visualization.server':visualServer});
const context=loadSource('src/features/asistente/business/business-context.server.ts',{'server-only':{},'./business-origin':origin,'../schemas/assistant.schema':loadSource('src/features/asistente/schemas/assistant.schema.ts')});
function mock(response,allowed=true){
  const calls=[];
  const chain={};
  for(const method of ['select','is','eq','ilike','order','range','limit','gte','lt','neq'])chain[method]=(...args)=>{calls.push([method,...args]);return chain;};
  chain.abortSignal=async()=>response;
  return {calls,client:{from(name){calls.push(['from',name]);return chain;},rpc(name,args){calls.push(['rpc',name,args]);return {abortSignal:async()=>name==='get_current_access_context'?{data:{active:allowed,roles:['admin']}}:response};}}};
}
const input={search:'',active:'all',offset:0,limit:20,includeCost:false};
test('ingredientes se consultan dinámicamente, sin costo por defecto ni proveedor',async()=>{
 const m=mock({data:[{name:'Harina',unit:'kg',type:'otros',active:true}],count:1,error:null}),audit=[];
 const result=await registry.createBusinessTools(m.client,new AbortController().signal,audit).listIngredients.execute(input,{});
 assert.equal(result.rows[0].name,'Harina');
 assert.deepEqual(m.calls[2],['select','name,type,unit,active',{count:'exact'}]);
 assert.equal(audit[0].outcome,'completed');
});
test('herramientas deniegan sin sesión administrativa y acotan llamadas',async()=>{
 const m=mock({data:[],count:0},false),audit=[];
 const tools=registry.createBusinessTools(m.client,new AbortController().signal,audit);
 await assert.rejects(()=>tools.listIngredients.execute(input,{}));
 assert.ok(!m.calls.some(c=>c[0]==='from'));
 const good=mock({data:[],count:0}),limited=registry.createBusinessTools(good.client,new AbortController().signal,[]);
 for(let i=0;i<registry.BUSINESS_CALLS;i++)await limited.listIngredients.execute(input,{});
 await assert.rejects(()=>limited.listIngredients.execute(input,{}));
});
test('ranking no transmite nombre al modelo, conserva tabla local',async()=>{
 const from='2026-01-01',to='2026-01-01';
 const m=mock({data:{kind:'ranking',source:'orders-v1',classification:'private',currency:'ARS',from,to,metric:'amount',limit:1,matchingCustomers:1,unlinkedOrders:0,rows:[{customer:'Nombre privado',amountArs:123,orderCount:2}]}});
 const audit=[],tools=registry.createBusinessTools(m.client,new AbortController().signal,audit);
 const result=await tools.getTopCustomers.execute({from,to,metric:'amount',limit:1},{});
 assert.ok(!JSON.stringify(result).includes('Nombre privado'));
 assert.match(registry.renderBusinessEvidence(audit),/Nombre privado/);
});
test('margen usa snapshots completos, sin contar cancelados ni costo actual',async()=>{
 const m=mock({data:[{product_name:'A',quantity:2,total:100,total_cost_snapshot:40,cost_snapshot_status:'complete'}],count:1});
 const tools=registry.createBusinessTools(m.client,new AbortController().signal,[]);
 const result=await tools.analyzeProductSales.execute({from:'2026-01-01',to:'2026-01-01',groupBy:'product',sortBy:'grossMargin',limit:10},{});
 assert.equal(result.rows[0].grossMargin,60);
 assert.ok(m.calls.some(c=>c[0]==='neq'&&c[1]==='orders.status'&&c[2]==='cancelado'));
});
test('no entrega agregados parciales ni ordena por costos desconocidos',async()=>{
 for(const response of [{data:[],count:1001},{data:[{product_name:'A',quantity:2,total:100,total_cost_snapshot:null,cost_snapshot_status:'missing'}],count:1}]){
  const m=mock(response),tools=registry.createBusinessTools(m.client,new AbortController().signal,[]);
  await assert.rejects(()=>tools.analyzeProductSales.execute({from:'2026-01-01',to:'2026-01-01',groupBy:'product',sortBy:'grossMargin',limit:10},{}));
 }
});
test('contexto no reenvía apéndice local ni turnos de prototipo',async()=>{
 const msg=(position,role,text,audit)=>({position,role,status:'completed',parts:[{type:'text',text}],metadata:{diagnostics:{}},knowledge_sources:[],tool_invocations:audit});
 const rows=[msg(3,'assistant','Respuesta'+origin.EVIDENCE_MARKER+' Nombre privado',[{classification:'business-agent-v1'}]),msg(2,'user','Consulta agente',null),msg(1,'assistant','Dato previo privado',null),msg(0,'user','Pregunta anterior',null)];
 const m=mock({data:rows});
 assert.deepEqual(await context.loadBusinessContext(m.client,'id',4,new AbortController().signal),[{question:'Consulta agente',answer:'Respuesta'}]);
});
test('agente oficial encadena herramientas distintas con resultados reales simulados',async()=>{
 const {streamText,stepCountIs,simulateReadableStream}=require('ai');
 const {MockLanguageModelV3}=require('ai/test');
 const m=mock({data:[{name:'Harina'}],count:1}),audit=[];
 const tools=registry.createBusinessTools(m.client,new AbortController().signal,audit);
 const usage={inputTokens:{total:10,noCache:10,cacheRead:0,cacheWrite:0},outputTokens:{total:5,text:5,reasoning:0}};
 const finish=reason=>({type:'finish',finishReason:{unified:reason,raw:reason},usage});
 const call=(id,toolName,args)=>({stream:simulateReadableStream({chunks:[{type:'stream-start',warnings:[]},{type:'tool-call',toolCallId:id,toolName,input:JSON.stringify(args)},finish('tool-calls')]})});
 const model=new MockLanguageModelV3({doStream:[
  call('one','listIngredients',input),call('two','listProducts',{search:'Harina',active:'all',offset:0,limit:5}),
  {stream:simulateReadableStream({chunks:[{type:'stream-start',warnings:[]},{type:'text-start',id:'1'},{type:'text-delta',id:'1',delta:'Consultas completadas'},{type:'text-end',id:'1'},finish('stop')]})}
 ]});
 const response=await streamText({model,prompt:'Consulta dinámica QA',tools,stopWhen:stepCountIs(5)}).text;
 assert.match(response,/Consultas completadas/);
 assert.equal(model.doStreamCalls.length,3);
 assert.equal(audit.length,2);
 assert.match(JSON.stringify(model.doStreamCalls[1].prompt),/Harina/);
});
test('análisis de pedidos tiene fechas argentinas y no suma cancelados',async()=>{
 const m=mock({data:[{created_at:'2026-01-02T02:00:00Z',status:'entregado',total:100},{created_at:'2026-01-02T02:00:00Z',status:'cancelado',total:99}],count:2});
 const tools=registry.createBusinessTools(m.client,new AbortController().signal,[]);
 const result=await tools.analyzeOrders.execute({from:'2026-01-01',to:'2026-01-02',groupBy:'day',status:'all',deliveryMethod:'all',sortBy:'period',limit:10},{});
 assert.deepEqual(result.rows,[{label:'2026-01-01',orders:2,amount:100,cancelled:1}]);
});
test('agente gratuito: siete herramientas sobre escenario aislado y coherente',async()=>{
 const evidence=[],tools=registry.createSyntheticBusinessTools(async()=>true,new AbortController().signal,evidence);
 const period={from:'2026-12-01',to:'2026-12-18'};
 const ingredients=await tools.listIngredients.execute({...input,search:'carne'},{});assert.equal(ingredients.rows[0].name,'Carne demo');assert.equal(ingredients.rows[0].unit_cost,undefined);
 const products=await tools.listProducts.execute({search:'burger',active:'active',offset:0,limit:10},{});assert.equal(products.total,2);
 const recipes=await tools.getRecipes.execute({product:'combo',ingredient:'',limit:10},{});assert.equal(recipes.componentCount,2);
 const summary=await tools.getSalesSummary.execute(period,{});assert.equal(summary.grossAmountArs,79500);assert.equal(summary.cancelledOrders,1);
 const ranking=await tools.getTopCustomers.execute({...period,metric:'amount',limit:10},{});assert.equal(ranking.rows[0].customer,'Cliente ficticio 03');assert.equal(ranking.rows.reduce((a,r)=>a+r.amountArs,0),summary.grossAmountArs);
 const orders=await tools.analyzeOrders.execute({...period,groupBy:'month',status:'all',deliveryMethod:'all',sortBy:'period',limit:10},{});assert.equal(orders.rows[0].amount,79500);
 // Call budget is shared; a new turn permits additional analytics.
 const next=registry.createSyntheticBusinessTools(async()=>true,new AbortController().signal,[]);
 const sales=await next.analyzeProductSales.execute({...period,groupBy:'product',sortBy:'revenue',limit:10},{});
 assert.equal(sales.rows.reduce((a,r)=>a+r.revenue,0),77500);
 assert.match(registry.renderBusinessEvidence(evidence,true),/fictici/i);
});
test('agente ficticio verifica permisos antes de cada herramienta',async()=>{
 const audit=[],tools=registry.createSyntheticBusinessTools(async()=>false,new AbortController().signal,audit);
 await assert.rejects(()=>tools.listIngredients.execute(input,{}));assert.equal(audit[0].outcome,'error');
});

test('partes visuales se originan sólo en herramientas ficticias autorizadas y conservan cifras',async()=>{
 const parts=[],audit=[],tools=registry.createSyntheticBusinessTools(async()=>true,new AbortController().signal,audit,parts);
 const period={from:'2026-12-01',to:'2026-12-18'};
 const summary=await tools.getSalesSummary.execute(period,{});
 const rank=await tools.getTopCustomers.execute({...period,metric:'amount',limit:1},{});
 const orders=await tools.analyzeOrders.execute({...period,groupBy:'month',status:'all',deliveryMethod:'all',sortBy:'period',limit:10},{});
 const sales=await tools.analyzeProductSales.execute({...period,groupBy:'product',sortBy:'revenue',limit:10},{});
 assert.deepEqual(parts.map(p=>p.type),['sales-summary','customer-ranking','order-groups','product-sales']);
 assert.deepEqual(parts.map(p=>p.data),[summary,rank,orders,sales]);
 assert.equal(parts[0].data.grossAmountArs,79500);
 assert.equal(parts[1].data.matchingCustomers,3);
 assert.equal(parts[1].data.rows.length,1);
 assert.equal(parts[2].data.rows[0].cancelled,1);
 assert.equal(parts[3].data.rows.reduce((sum,r)=>sum+r.revenue,0),77500);
 assert.ok(!JSON.stringify(audit).includes('grossAmountArs'));
 assert.deepEqual(visualServer.buildVisualizationEnvelope(parts).parts,parts);
});
test('sin autorización, abortado o consulta de catálogo no genera partes visuales',async()=>{
 const parts=[],period={from:'2026-12-01',to:'2026-12-18'},signal=new AbortController();
 const denied=registry.createSyntheticBusinessTools(async()=>false,signal.signal,[],parts);
 await assert.rejects(()=>denied.getSalesSummary.execute(period,{}));
 const ok=registry.createSyntheticBusinessTools(async()=>true,signal.signal,[],parts);
 await ok.listIngredients.execute(input,{});
 signal.abort();
 await assert.rejects(()=>ok.getSalesSummary.execute(period,{}));
 assert.deepEqual(parts,[]);
});

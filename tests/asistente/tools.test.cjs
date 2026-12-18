/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const {streamText,stepCountIs,simulateReadableStream}=require('ai');
const {MockLanguageModelV3}=require('ai/test');
const fixture=loadSource('src/features/asistente/tools/synthetic-business.server.ts',{'server-only':{}});
const {createAssistantTools,MAX_TOOL_CALLS}=loadSource('src/features/asistente/tools/assistant-tools.server.ts',{'server-only':{},'./synthetic-business.server':fixture});
const {generateAssistantResponse}=loadSource('src/features/asistente/services/assistant-generation.server.ts');
const period={from:'2026-12-01',to:'2026-12-31'};
const input={...period,metric:'amount',limit:10};
function setup(t,authorize=async()=>true){
  t.mock.method(console,'info',()=>{});
  const cancel=new AbortController();
  return {cancel,tools:createAssistantTools({authorize,signal:cancel.signal})};
}
test('ranking determinista, sin cancelados y con límite',()=>{
  const result=fixture.getTopCustomers(input);
  assert.equal(result.rows.length,10);
  assert.equal(result.matchingCustomers,12);
  assert.deepEqual(result.rows[0],{customer:'Cliente ficticio 01',amountArs:122500,orderCount:2});
  assert.equal(result.rows[1].amountArs,115000);
  assert.equal(result.rows[9].customer,'Cliente ficticio 10');
  assert.equal(result.classification,'synthetic');
  assert.deepEqual(fixture.getTopCustomers({...input,metric:'orders'}).rows.slice(0,3).map(r=>r.customer),
    ['Cliente ficticio 01','Cliente ficticio 02','Cliente ficticio 12']);
});
test('resumen usa centavos, período inclusivo y no inventa cuando no hay datos',()=>{
  const result=fixture.getSalesSummary(period);
  assert.equal(result.orderCount,15);assert.equal(result.customerCount,12);
  assert.equal(result.totalAmountArs,788500);
  assert.equal(fixture.getSalesSummary({from:'2026-12-05',to:'2026-12-05'}).totalAmountArs,780000);
  assert.equal(fixture.getSalesSummary({from:'2026-10-01',to:'2026-10-31'}).orderCount,0);
  assert.deepEqual(fixture.getTopCustomers({...input,from:'2026-10-01',to:'2026-10-31'}).rows,[]);
});
test('esquemas estrictos rechazan fechas inexistentes, rango, límite, SQL e identidad del cliente',()=>{
  for(const bad of [{...input,from:'2026-02-30'},{...input,from:'2027-01-01'},{...input,from:'2024-01-01'},
    {...input,limit:21},{...input,metric:'profit'},{...input,sql:'SELECT *'},{...input,ownerId:'other'}]){
    assert.equal(fixture.topCustomersSchema.safeParse(bad).success,false);
  }
});
test('ejecución vuelve a validar input y permisos, incluso si el SDK se omite',async t=>{
  let checks=0;
  const {tools}=setup(t,async()=>{checks++;return checks===1;});
  await assert.rejects(tools.getTopCustomers.execute({...input,limit:21},{}),/No se pudo ejecutar/);
  assert.equal(checks,0);
  assert.equal((await tools.getTopCustomers.execute(input,{})).rows.length,10);
  await assert.rejects(tools.getSalesSummary.execute(period,{}),/No se pudo ejecutar/);
  assert.equal(checks,2);
});
test('presupuesto compartido entre herramientas y llamadas concurrentes',async t=>{
  const {tools}=setup(t);
  const results=await Promise.allSettled(Array.from({length:MAX_TOOL_CALLS+2},()=>tools.getSalesSummary.execute(period,{})));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,MAX_TOOL_CALLS);
});
test('cancelación, error de autorización y revocación no devuelven datos',async t=>{
  const {tools,cancel}=setup(t,async()=>{cancel.abort();return true;});
  await assert.rejects(tools.getTopCustomers.execute(input,{}),/No se pudo ejecutar/);
  await assert.rejects(tools.getSalesSummary.execute(period,{}),/No se pudo ejecutar/);
});
test('SDK oficial realiza tool call, recibe resultado y genera texto en siguiente paso sin red',async t=>{
  const {tools,cancel}=setup(t);
  const usage={inputTokens:{total:10,noCache:10,cacheRead:0,cacheWrite:0},outputTokens:{total:5,text:5,reasoning:0}};
  const finish=reason=>({type:'finish',finishReason:{unified:reason,raw:reason},usage});
  const model=new MockLanguageModelV3({doStream:[
    {stream:simulateReadableStream({chunks:[{type:'stream-start',warnings:[]},{type:'tool-call',toolCallId:'call-1',toolName:'getTopCustomers',input:JSON.stringify(input)},finish('tool-calls')]})},
    {stream:simulateReadableStream({chunks:[{type:'stream-start',warnings:[]},{type:'text-start',id:'1'},{type:'text-delta',id:'1',delta:'Ranking ficticio: Cliente ficticio 01'},{type:'text-end',id:'1'},finish('stop')]})},
  ]});
  const result=await generateAssistantResponse({model:'gemini-test',contextTurns:0,signal:cancel.signal,timeout:new AbortController().signal,
    createStream:onError=>streamText({model,prompt:'Top 10 clientes ficticios',tools,stopWhen:stepCountIs(3),onError:({error})=>onError(error)}).fullStream,
    onText:()=>{}});
  assert.equal(result.status,'completed');assert.match(result.answer,/Cliente ficticio 01/);
  assert.equal(model.doStreamCalls.length,2);
  assert.match(JSON.stringify(model.doStreamCalls[1].prompt),/122500/);
  assert.equal(result.diagnostics.attempts[0].inputTokens,20);
});
test('auditoría acotada guarda resultado exacto, rechazo sin payload y orden de inicio',async t=>{
  t.mock.method(console,'info',()=>{});
  const audit=[],signal=new AbortController().signal;
  const tools=createAssistantTools({signal,audit,authorize:async()=>true});
  const valid=await tools.getTopCustomers.execute(input,{});
  await assert.rejects(tools.getSalesSummary.execute({...period,secret:'MUST_NOT_PERSIST'},{}));
  await tools.getSalesSummary.execute(period,{});
  await assert.rejects(tools.getSalesSummary.execute(period,{}));
  assert.equal(audit.length,3);
  assert.deepEqual(audit[0].result,valid);
  assert.equal(audit[1].outcome,'invalid_input');assert.equal(audit[1].result,null);
  assert.equal(audit[2].result.totalAmountArs,788500);
  assert.doesNotMatch(JSON.stringify(audit),/MUST_NOT_PERSIST/);
});
test('instantánea de turno interrumpido no cambia por una ejecución tardía',async t=>{
  t.mock.method(console,'info',()=>{});
  const audit=[];const cancel=new AbortController();
  let allow;
  const tools=createAssistantTools({signal:cancel.signal,audit,authorize:()=>new Promise(resolve=>{allow=resolve;})});
  const pending=tools.getSalesSummary.execute(period,{});
  const snapshot=audit.slice();
  assert.deepEqual(snapshot,[{name:'getSalesSummary',outcome:'interrupted',durationMs:null,result:null}]);
  cancel.abort();allow(true);
  await assert.rejects(pending);
  assert.equal(snapshot[0].durationMs,null);assert.equal(snapshot[0].result,null);
  assert.equal(audit[0].outcome,'interrupted');
});

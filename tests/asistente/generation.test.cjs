/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {APICallError,TypeValidationError}=require('ai');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const {generateAssistantResponse,classifyProviderError}=loadSource('src/features/asistente/services/assistant-generation.server.ts');
const apiError=(statusCode,providerStatus)=>new APICallError({
  message:'SECRET_RAW_PROMPT',url:'https://example.test?key=SECRET_KEY',requestBodyValues:{prompt:'SECRET_PROMPT'},
  statusCode,data:{error:{status:providerStatus,message:'SECRET_GOOGLE_MESSAGE'}},responseBody:'SECRET_BODY'
});
function setup(events,options={}){
  const timeout=new AbortController(),cancel=new AbortController();
  let calls=0,shown='';
  const run=()=>generateAssistantResponse({
    model:'gemini-test',contextTurns:1,signal:AbortSignal.any([timeout.signal,cancel.signal]),timeout:timeout.signal,
    createStream:async function*(onError){
      const items=events[calls++];
      for(const event of items){
        if(typeof event==='function'){event({timeout,cancel,onError});continue;}
        yield event;
      }
    },
    onText:text=>{shown+=text;},...options
  });
  return {run,calls:()=>calls,shown:()=>shown,timeout,cancel};
}
const text=(text)=>({type:'text-delta',text});
const error=(error)=>({type:'error',error});
const finish={type:'finish',finishReason:'stop',rawFinishReason:'STOP',totalUsage:{inputTokens:10,outputTokens:5}};
test('diagnóstico exitoso conserva motivo, tokens y latencia sin contenido',async()=>{
  const t=setup([[text('SECRET_ANSWER'),finish]]);const r=await t.run();
  assert.equal(r.status,'completed');assert.equal(r.answer,'SECRET_ANSWER');assert.equal(t.shown(),r.answer);
  assert.equal(r.diagnostics.attempts[0].providerFinishReason,'STOP');
  assert.equal(r.diagnostics.attempts[0].inputTokens,10);
  assert.ok(r.diagnostics.firstTextMs>=0);assert.ok(!JSON.stringify(r.diagnostics).includes('SECRET'));
});
test('503 antes de texto permite exactamente un reintento y conserva el primer error',async()=>{
  const t=setup([[error(apiError(503,'UNAVAILABLE'))],[text('QA'),finish]]);const r=await t.run();
  assert.equal(t.calls(),2);assert.equal(r.status,'completed');assert.equal(r.diagnostics.attempts[0].httpStatus,503);
  assert.equal(r.diagnostics.attempts[0].providerStatus,'UNAVAILABLE');
  assert.ok(!JSON.stringify(r.diagnostics).includes('SECRET'));
});
test('503 repetido queda en error sin tercer intento',async()=>{
  const t=setup([[error(apiError(503,'UNAVAILABLE'))],[error(apiError(503,'UNAVAILABLE'))]]);const r=await t.run();
  assert.equal(t.calls(),2);assert.equal(r.status,'error');
});
test('no regenera texto parcial ni mezcla dos respuestas',async()=>{
  const t=setup([[text('parcial'),error(apiError(503,'UNAVAILABLE'))]]);const r=await t.run();
  assert.equal(t.calls(),1);assert.equal(r.answer,'parcial');assert.equal(r.status,'error');
});
test('429, credenciales, formato inválido y modelo inexistente no se reintentan',async()=>{
  for(const [http,provider,code] of [[429,'RESOURCE_EXHAUSTED','quota'],[403,'PERMISSION_DENIED','access'],[400,'INVALID_ARGUMENT','invalid_request'],[404,'NOT_FOUND','model_not_found']]){
    const t=setup([[error(apiError(http,provider))]]);const r=await t.run();
    assert.equal(t.calls(),1);assert.equal(r.diagnostics.terminalCode,code);
  }
});
test('distingue timeout de cancelación y guarda el texto parcial',async()=>{
  for(const field of ['timeout','cancel']){
    const t=setup([[text('parcial'),ctx=>ctx[field].abort(),{type:'abort'}]]);
    const r=await t.run();assert.equal(r.status,'interrupted');assert.equal(r.answer,'parcial');
    assert.equal(r.diagnostics.terminalCode,field==='timeout'?'timeout':'cancelled');
  }
});
test('bloqueo de contenido y respuesta vacía son errores explícitos',async()=>{
  const t=setup([[{...finish,finishReason:'content-filter',rawFinishReason:'SAFETY'}]]);
  const r=await t.run();assert.equal(r.diagnostics.terminalCode,'content_filter');assert.equal(t.calls(),1);
  const e=await setup([[finish]]).run();assert.equal(e.diagnostics.terminalCode,'empty_response');
});
test('errores de validación del SDK no exponen payload ni se reintentan',()=>{
  const issue=classifyProviderError(new TypeValidationError({value:'SECRET_VALUE',cause:new Error('SECRET_CAUSE')}));
  assert.equal(issue.code,'schema_validation');assert.equal(issue.retryable,false);assert.ok(!JSON.stringify(issue).includes('SECRET'));
});
test('contexto no válido no llama al proveedor',async()=>{
  const t=setup([],{contextValid:false});const r=await t.run();
  assert.equal(t.calls(),0);assert.equal(r.diagnostics.terminalCode,'invalid_context');
});
test('conserva uso informado por el proveedor aunque el stream falle después del paso',async()=>{
  const t=setup([[text('parcial'),{type:'finish-step',usage:{inputTokens:12,outputTokens:7}},error(apiError(503,'UNAVAILABLE'))]]);
  const r=await t.run();
  assert.equal(r.status,'error');assert.equal(r.diagnostics.attempts[0].inputTokens,12);assert.equal(r.diagnostics.attempts[0].outputTokens,7);
});
test('múltiples pasos suman tokens informados si falla antes del cierre',async()=>{
  const r=await setup([[{type:'tool-call'}, {type:'finish-step',usage:{inputTokens:12,outputTokens:7}},
    {type:'finish-step',usage:{inputTokens:20,outputTokens:4}},error(apiError(503,'UNAVAILABLE'))]]).run();
  assert.equal(r.status,'error');assert.equal(r.diagnostics.attempts.length,1);
  assert.equal(r.diagnostics.attempts[0].inputTokens,32);assert.equal(r.diagnostics.attempts[0].outputTokens,11);
});
test('tool-error no expone errores crudos ni permite éxito',async()=>{
  const r=await setup([[{type:'tool-error',error:new Error('SECRET')},text('inventado'),finish]]).run();
  assert.equal(r.status,'error');assert.equal(r.answer,'');assert.equal(r.diagnostics.terminalCode,'tool_error');
  assert.doesNotMatch(JSON.stringify(r),/SECRET/);
});

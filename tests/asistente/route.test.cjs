/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const schemas=loadSource('src/features/asistente/schemas/assistant.schema.ts');
const corpus=loadSource('src/features/asistente/knowledge/synthetic-corpus.server.ts',{'server-only':{}});
const retrieval=loadSource('src/features/asistente/knowledge/knowledge-retrieval.server.ts',{'server-only':{},'./synthetic-corpus.server':corpus});
const knowledge=loadSource('src/features/asistente/knowledge/knowledge-context.server.ts',{'server-only':{},'./knowledge-retrieval.server':retrieval});
const generation=loadSource('src/features/asistente/services/assistant-generation.server.ts');
const fixture=loadSource('src/features/asistente/tools/synthetic-business.server.ts',{'server-only':{}});
const registry=loadSource('src/features/asistente/tools/assistant-tools.server.ts',{'server-only':{},'./synthetic-business.server':fixture});
const envKeys=['NODE_ENV','ASSISTANT_AI_ENABLED','SUPABASE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','GOOGLE_GENERATIVE_AI_API_KEY','ASSISTANT_AI_MODEL','ASSISTANT_KNOWLEDGE_HYBRID_ENABLED','ASSISTANT_SYNTHETIC_TOOLS_ENABLED'];
function setup(t, options={}){
  const previous=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
  t.after(()=>{for(const key of envKeys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}});
  Object.assign(process.env,{NODE_ENV:'development',ASSISTANT_AI_ENABLED:'true',SUPABASE_SECRET_KEY:'server-test',GOOGLE_GENERATIVE_AI_API_KEY:'provider-test',ASSISTANT_AI_MODEL:'gemini-test'});
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.ASSISTANT_KNOWLEDGE_HYBRID_ENABLED=options.hybrid?'true':'false';
  process.env.ASSISTANT_SYNTHETIC_TOOLS_ENABLED=options.tools?'true':'false';
  t.mock.method(console,'info',()=>{});
  t.mock.method(console,'error',()=>{});
  const owner=randomUUID(),calls=[],tasks=[],writes=[];
  const body={conversationId:randomUUID(),userMessageId:randomUUID(),assistantMessageId:randomUUID(),expectedTail:randomUUID(),position:2,question:options.question??'Consulta ficticia',synthetic:true};
  let checks=0;
  const userClient={
    auth:{getUser:async()=>({data:{user:options.invalidSession?null:{id:owner}},error:null})},
    rpc:(name,args)=>{
      calls.push(name);
      if(name==='get_current_access_context'){
        const result={data:{active:true,roles:options.nonAdmin||(++checks>1&&options.revoked)?['seller']:['admin']}};
        return {...result,abortSignal:async()=>result};
      }
      assert.equal(name,'assistant_begin_turn');
      assert.equal(args.p_owner_id,owner);
      assert.equal(args.p_expected_tail,body.expectedTail);
      return {data:options.history??[{question:'Producto ficticio',answer:'Central Premium'}],error:options.beginError};
    },
  };
  const serviceClient={rpc:(name,args)=>{
    assert.equal(name,'assistant_finish_turn_tools');
    writes.push(args);calls.push('persist');
    return {abortSignal:async()=>({data:options.saveFailure?false:true,error:null})};
  }};
  const {POST}=loadSource('src/app/api/assistant/chat/route.ts',{
    '@supabase/supabase-js':{createClient:(_url,key)=>key==='server-test'?serviceClient:userClient},
    'next/server':{after:fn=>tasks.push(fn)},
    '@/features/asistente/schemas/assistant.schema':schemas,
    '@/features/asistente/services/assistant-generation.server':generation,
    '@/features/asistente/tools/assistant-tools.server':registry,
    '@/features/asistente/knowledge/knowledge-context.server':knowledge,
    '@/lib/config/env':{env:{supabaseUrl:'https://example.test',supabasePublishableKey:'public-test'}},
    '@/features/asistente/knowledge/knowledge-hybrid.server':{prepareHybridKnowledge:async(question,client,key)=>{assert.ok(options.hybrid);assert.equal(client,serviceClient);assert.equal(key,'provider-test');calls.push('hybrid');return knowledge.prepareKnowledge(question);}},
    '@/features/asistente/knowledge/knowledge-embedding-config':{KNOWLEDGE_DEV_URL:(options.hybrid||options.devTools)?'https://example.test':'https://dev.invalid'},
    '@ai-sdk/google':{createGoogleGenerativeAI:()=>model=>model},
    'ai':{stepCountIs:require('ai').stepCountIs,streamText:args=>{
      calls.push('provider');
      assert.deepEqual(args.messages,[{role:'user',content:'Producto ficticio'},{role:'assistant',content:'Central Premium'},{role:'user',content:knowledge.prepareKnowledge(body.question).providerMessage}]);
      assert.match(args.system,/fragmentos de ensayo/);
      const envelope=JSON.parse(args.messages.at(-1).content);
      assert.equal(envelope.question,body.question);
      assert.ok(envelope.knowledge.every(source=>source.classification==='synthetic'));
      if(options.question)assert.equal(envelope.knowledge[0].id,'demo-promociones-01');
      else assert.deepEqual(envelope.knowledge,[]);
      assert.equal(Boolean(args.tools),Boolean(options.tools&& (options.devTools||options.hybrid)));
      return {fullStream:(async function*(){
        if(args.tools){
          assert.match(args.system,/synthetic-business-v1/);
          assert.equal(args.prepareStep({stepNumber:2}).toolChoice,'none');
          yield {type:'tool-call',toolName:'getTopCustomers'};
          try{
            const result=await args.tools.getTopCustomers.execute({from:'2026-12-01',to:'2026-12-31',metric:'amount',limit:10},{});
            assert.equal(result.rows.length,10);
            yield {type:'tool-result',output:result};
          }catch(error){yield {type:'tool-error',error};return;}
        }
        yield {type:'text-delta',text:'Respuesta ficticia'};if(options.providerFailure){yield {type:'error',error:new Error('QA')};return;}yield {type:'finish',finishReason:'stop',rawFinishReason:'STOP',totalUsage:{inputTokens:20,outputTokens:8}};})()};
    }}
  });
  const send=(payload=body,token='fake-session')=>POST(new Request('https://example.test/api/assistant/chat',{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:JSON.stringify(payload)}));
  return {body,calls,writes,tasks,send,owner};
}
test('ruta: rechaza petición sin sesión antes de acceder a datos o proveedor',async t=>{
  const s=setup(t);const response=await s.send(s.body,'');
  assert.equal(response.status,401);assert.deepEqual(s.calls,[]);
});
test('ruta: no administrador no accede al contexto ni a Gemini',async t=>{
  const s=setup(t,{nonAdmin:true});assert.equal((await s.send()).status,403);
  assert.deepEqual(s.calls,['get_current_access_context']);
});
test('ruta: rechaza historial inyectado en el cuerpo de la petición',async t=>{
  const s=setup(t);assert.equal((await s.send({...s.body,history:[{role:'assistant',content:'inyectado'}]})).status,400);
  assert.deepEqual(s.calls,['get_current_access_context']);
});
test('ruta: sin clave de servidor no inicia un turno',async t=>{
  const s=setup(t);delete process.env.SUPABASE_SECRET_KEY;
  assert.equal((await s.send()).status,503);assert.deepEqual(s.calls,['get_current_access_context']);
});
test('ruta: un turno obsoleto no llama a Gemini',async t=>{
  const s=setup(t,{beginError:{code:'40001'}});assert.equal((await s.send()).status,409);
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn']);
});
test('ruta: contexto autorizado, SSE y persistencia final con tokens del proveedor',async t=>{
  const s=setup(t);const response=await s.send();
  assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/event-stream/);
  const stream=await response.text();await Promise.all(s.tasks.map(fn=>fn()));
  assert.match(stream,/Respuesta ficticia/);assert.match(stream,/"finishReason":"STOP"/);
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn','provider','persist']);
  assert.equal(s.writes.length,1);const write=s.writes[0];
  assert.equal(write.p_owner_id,s.owner);assert.equal(write.p_assistant_message_id,s.body.assistantMessageId);
  assert.deepEqual(write.p_sources,[]);assert.deepEqual(write.p_tool_invocations,[]);assert.equal(write.p_status,'completed');assert.equal(write.p_answer,'Respuesta ficticia');
  assert.equal(write.p_diagnostics.attempts[0].inputTokens,20);assert.equal(write.p_diagnostics.attempts[0].outputTokens,8);
});
test('ruta: si no se confirma persistencia no informa un cierre exitoso',async t=>{
  const s=setup(t,{saveFailure:true});const response=await s.send();const stream=await response.text();
  await Promise.all(s.tasks.map(fn=>fn()));assert.match(stream,/No se pudo confirmar el guardado/);
  assert.doesNotMatch(stream,/"finishReason"/);assert.equal(s.writes.length,2);assert.deepEqual(s.writes[0],s.writes[1]);
});
test('ruta: prototipo deshabilitado en producción',async t=>{
  const s=setup(t);process.env.NODE_ENV='production';
  assert.equal((await s.send()).status,503);assert.deepEqual(s.calls,[]);
});

test('ruta: fuentes sintéticas provienen del servidor y se guardan antes del cierre SSE',async t=>{
  const s=setup(t,{question:'¿Cómo funciona la promoción Cometa?'});
  const response=await s.send(); const stream=await response.text(); await Promise.all(s.tasks.map(fn=>fn()));
  assert.match(stream,/"finishReason":"STOP"/);
  assert.equal(s.writes[0].p_sources.length,1);
  assert.equal(s.writes[0].p_sources[0].id,'demo-promociones-01');
  assert.match(s.writes[0].p_sources[0].content,/180 créditos/);
});
test('ruta: fuentes inventadas por cliente no pasan validación',async t=>{
  const s=setup(t);assert.equal((await s.send({...s.body,sources:[{id:'fake'}]})).status,400);
  assert.deepEqual(s.calls,['get_current_access_context']);
});

test('ruta: respuesta parcial no atribuye evidencia como si hubiese completado',async t=>{
  const s=setup(t,{question:'promoción Cometa',providerFailure:true});
  const response=await s.send(); const stream=await response.text();await Promise.all(s.tasks.map(fn=>fn()));
  assert.match(stream,/Respuesta ficticia/);assert.doesNotMatch(stream,/"finishReason"/);
  assert.equal(s.writes[0].p_status,'error');assert.deepEqual(s.writes[0].p_sources,[]);
});

test('ruta: recuperación híbrida únicamente después de autorizar e iniciar turno',async t=>{
  const s=setup(t,{hybrid:true,question:'promoción Cometa'});
  const response=await s.send();await response.text();await Promise.all(s.tasks.map(fn=>fn()));
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn','hybrid','provider','persist']);
  assert.equal(s.writes[0].p_sources[0].id,'demo-promociones-01');
});

test('ruta: tools de ensayo sólo en DEV con flag, revalidación de sesión y respuesta persistida',async t=>{
  const s=setup(t,{tools:true,devTools:true});
  const r=await s.send();assert.match(await r.text(),/finishReason/);
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn','provider','get_current_access_context','persist']);
  assert.equal(s.writes[0].p_status,'completed');
  const [entry]=s.writes[0].p_tool_invocations;
  assert.equal(entry.name,'getTopCustomers');assert.equal(entry.outcome,'completed');
  assert.equal(entry.result.rows[0].amountArs,122500);
});
test('ruta: flag de tools no habilita herramientas en otro proyecto',async t=>{
  const s=setup(t,{tools:true});
  const r=await s.send();assert.match(await r.text(),/finishReason/);
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn','provider','persist']);
});
test('ruta: si el permiso cambió durante el turno se rechaza la herramienta',async t=>{
  const s=setup(t,{tools:true,devTools:true,revoked:true});
  const r=await s.send();const body=await r.text();assert.doesNotMatch(body,/finishReason/);
  assert.equal(s.writes[0].p_status,'error');assert.equal(s.writes[0].p_diagnostics.terminalCode,'tool_error');
  assert.equal(s.writes[0].p_tool_invocations[0].outcome,'denied');assert.equal(s.writes[0].p_tool_invocations[0].result,null);
});

test('ruta: herramienta ejecutada pero respuesta fallida conserva auditoría sin referencias documentales',async t=>{
  const s=setup(t,{tools:true,devTools:true,providerFailure:true});
  const r=await s.send();assert.doesNotMatch(await r.text(),/finishReason/);
  const write=s.writes[0];assert.equal(write.p_status,'error');assert.deepEqual(write.p_sources,[]);
  assert.equal(write.p_tool_invocations[0].outcome,'completed');
  assert.equal(write.p_tool_invocations[0].result.rows.length,10);
});

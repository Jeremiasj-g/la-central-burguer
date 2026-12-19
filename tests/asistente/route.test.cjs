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
const privateSchema=loadSource('src/features/asistente/private/private-metrics.schema.ts');
const privateAnswer=loadSource('src/features/asistente/private/private-answer.server.ts',{'server-only':{}});
const visualSchema=loadSource('src/features/asistente/visualizations/visualization.schema.ts');
const visualServer=loadSource('src/features/asistente/visualizations/visualization.server.ts',{'server-only':{},'./visualization.schema':visualSchema});
const analytics=loadSource('src/features/asistente/business/business-analytics.ts',{'../private/private-metrics.schema':privateSchema});
const catalog=loadSource('src/features/asistente/business/synthetic-catalog.server.ts',{'server-only':{},'./business-analytics':analytics});
const businessConfig=loadSource('src/features/asistente/business/business-config.server.ts',{'server-only':{}});
const envKeys=['ASSISTANT_SYNTHETIC_AGENT_ENABLED','ASSISTANT_BUSINESS_AGENT_ENABLED','ASSISTANT_BUSINESS_DATA_APPROVED','ASSISTANT_BUSINESS_GOOGLE_API_KEY','NODE_ENV','ASSISTANT_AI_ENABLED','SUPABASE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','GOOGLE_GENERATIVE_AI_API_KEY','ASSISTANT_AI_MODEL','ASSISTANT_KNOWLEDGE_HYBRID_ENABLED','ASSISTANT_SYNTHETIC_TOOLS_ENABLED','ASSISTANT_PRIVATE_METRICS_ENABLED'];
function setup(t, options={}){
  const previous=Object.fromEntries(envKeys.map(key=>[key,process.env[key]]));
  t.after(()=>{for(const key of envKeys){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}});
  Object.assign(process.env,{NODE_ENV:'development',ASSISTANT_AI_ENABLED:'true',SUPABASE_SECRET_KEY:'server-test',GOOGLE_GENERATIVE_AI_API_KEY:'provider-test',ASSISTANT_AI_MODEL:'gemini-test'});
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.ASSISTANT_SYNTHETIC_AGENT_ENABLED=options.syntheticAgent?'true':'false';
  process.env.ASSISTANT_BUSINESS_AGENT_ENABLED=options.agent?'true':'false';
  process.env.ASSISTANT_BUSINESS_DATA_APPROVED=options.approved?'true':'false';
  process.env.ASSISTANT_BUSINESS_GOOGLE_API_KEY=options.sameKey?'provider-test':'paid-test';
  process.env.ASSISTANT_KNOWLEDGE_HYBRID_ENABLED=options.hybrid?'true':'false';
  process.env.ASSISTANT_SYNTHETIC_TOOLS_ENABLED=options.tools?'true':'false';
  process.env.ASSISTANT_PRIVATE_METRICS_ENABLED=options.private?'true':'false';
  if(options.noKey)delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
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
      if(name==='assistant_private_metrics'){
        const period=options.privatePeriod??{from:'2026-01-01',to:'2026-01-01'};
        assert.deepEqual(args,{p_kind:'summary',p_from:period.from,p_to:period.to,p_metric:null,p_limit:null});
        return {abortSignal:async()=>({data:{kind:'summary',classification:'private',source:'orders-v1',currency:'ARS',...period,grossAmountArs:123,validOrders:1,cancelledOrders:0,linkedCustomers:1,unlinkedOrders:0}})};
      }
      assert.equal(name,(options.private||options.agent)?'assistant_begin_turn_routed':'assistant_begin_turn');
      if(options.private||options.agent)assert.equal(args.p_private,true);
      assert.equal(args.p_owner_id,owner);
      assert.equal(args.p_expected_tail,body.expectedTail);
      return {data:options.history??[{question:'Producto ficticio',answer:'Central Premium'}],error:options.beginError};
    },
  };
  const serviceClient={rpc:(name,args)=>{
    assert.equal(name,options.agent?'assistant_finish_business_turn':options.syntheticAgent?'assistant_finish_synthetic_agent_turn':options.private?'assistant_finish_private_turn':'assistant_finish_turn_tools');
    writes.push(args);calls.push('persist');
    return {abortSignal:async()=>({data:options.saveFailure?false:true,error:null})};
  }};
  const {POST}=loadSource('src/app/api/assistant/chat/route.ts',{
    '@supabase/supabase-js':{createClient:(_url,key)=>key==='server-test'?serviceClient:userClient},
    'next/server':{after:fn=>tasks.push(fn)},
    '@/features/asistente/schemas/assistant.schema':schemas,
    '@/features/asistente/business/business-config.server':businessConfig,
    '@/features/asistente/business/business-tools.server':{BUSINESS_STEPS:5,createBusinessTools:()=>({listIngredients:{}}),createSyntheticBusinessTools:(authorize,_signal,_evidence,parts)=>({listIngredients:{},authorize,parts}),renderBusinessEvidence:()=>'\n\nEvidencia DEV'},
    '@/features/asistente/visualizations/visualization.server':visualServer,
    '@/features/asistente/business/business-context.server':{loadBusinessContext:async()=>[]},
    '@/features/asistente/services/assistant-generation.server':generation,
    '@/features/asistente/private/private-metrics.schema':privateSchema,
    '@/features/asistente/private/private-answer.server':privateAnswer,
    '@/features/asistente/tools/assistant-tools.server':registry,
    '@/features/asistente/knowledge/knowledge-context.server':knowledge,
    '@/lib/config/env':{env:{supabaseUrl:'https://example.test',supabasePublishableKey:'public-test'}},
    '@/features/asistente/knowledge/knowledge-hybrid.server':{prepareHybridKnowledge:async(question,client,key)=>{assert.ok(options.hybrid);assert.equal(client,serviceClient);assert.equal(key,'provider-test');calls.push('hybrid');return knowledge.prepareKnowledge(question);}},
    '@/features/asistente/knowledge/knowledge-embedding-config':{KNOWLEDGE_DEV_URL:(options.hybrid||options.devTools||options.private||options.agent||(options.syntheticAgent&&!options.nonDevSynthetic))?'https://example.test':'https://dev.invalid'},
    '@ai-sdk/google':{createGoogleGenerativeAI:({apiKey})=>{assert.equal(apiKey,options.agent?'paid-test':'provider-test');return model=>model}},
    'ai':{stepCountIs:require('ai').stepCountIs,streamText:args=>{
      calls.push('provider');
      if(options.syntheticAgent){
        assert.match(args.system,/FICTICIO synthetic-business-v2/);
        assert.equal(JSON.parse(args.messages.at(-1).content).question,body.question);
        assert.ok(args.tools.listIngredients);
        assert.equal(args.prepareStep({stepNumber:4}).toolChoice,'none');
        return {fullStream:(async function*(){assert.equal(await args.tools.authorize(new AbortController().signal),true);if(options.visual){
          const period={from:'2026-11-01',to:'2026-11-30'};
          args.tools.parts.push(visualServer.buildVisualization({type:'sales-summary',input:period},catalog.fixtureSummary(period),1));
        }yield {type:'text-delta',text:'Agente ficticio DEV'};if(options.providerFailure){yield {type:'error',error:new Error('QA')};return;}yield {type:'finish',finishReason:'stop',rawFinishReason:'STOP',totalUsage:{inputTokens:20,outputTokens:8}};})()};
      }
      if(options.agent){
        assert.equal(args.messages.at(-1).content,body.question);
        assert.ok(args.tools.listIngredients);
        assert.equal(args.prepareStep({stepNumber:4}).toolChoice,'none');
        return {fullStream:(async function*(){yield {type:'text-delta',text:'Agente DEV'};yield {type:'finish',finishReason:'stop',rawFinishReason:'STOP',totalUsage:{inputTokens:20,outputTokens:8}};})()};
      }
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

test('consulta real en chat unificado no requiere clave, ni consulta Gemini/RAG, ni registra consumo',async t=>{
  const s=setup(t,{private:true,hybrid:true,noKey:true,question:'Resumen de ventas del 2026-01-01 al 2026-01-01',history:[{question:'SECRETO',answer:'SECRETO'}]});
  const r=await s.send();const body=await r.text();
  assert.equal(r.status,200);assert.match(body,/Resumen de ventas/);assert.match(body,/123/);assert.match(body,/finishReason/);
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn_routed','assistant_private_metrics','persist']);
  assert.doesNotMatch(JSON.stringify(s.writes),/SECRETO|p_diagnostics|p_sources/);
});
test('consulta privada incompleta pide aclaración sin llamar modelo ni métricas',async t=>{
  const s=setup(t,{private:true,question:'Top 10 clientes'});
  const r=await s.send();assert.match(await r.text(),/indicá un período/);
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn_routed','persist']);
});
test('chat ya privado no envía seguimiento arbitrario al proveedor',async t=>{
  const s=setup(t,{private:true,question:'¿Y cuáles son sus teléfonos?'});
  const r=await s.send({...s.body,synthetic:false});assert.match(await r.text(),/Este chat es privado/);
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn_routed','persist']);
});
test('flag privado apagado no degrada a Gemini',async t=>{
  const s=setup(t,{question:'Top 10 clientes'});
  assert.equal((await s.send()).status,503);assert.deepEqual(s.calls,['get_current_access_context']);
});
test('el RPC previo impide enviar un chat privado al proveedor aunque el cliente solicite synthetic',async t=>{
  const s=setup(t,{beginError:{code:'42501'}});
  assert.equal((await s.send()).status,403);assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn']);
});

test('consulta coloquial de noviembre ejecuta RPC de métricas y no llama Gemini',async t=>{
  const today=privateSchema.businessToday();
  const month=Number(today.slice(5,7)),year=Number(today.slice(0,4))-(month<11?1:0);
  const from=year+'-11-01',to=month===11?today:year+'-11-30';
  const s=setup(t,{private:true,noKey:true,question:'Hola, dime cuanto vendimos en noviembre porfa',privatePeriod:{from,to}});
  const response=await s.send();
  const body=await response.text();
  assert.equal(response.status,200);assert.match(body,/Facturación bruta/);assert.ok(body.includes(from)&&body.includes(to));
  assert.deepEqual(s.calls,['get_current_access_context','assistant_begin_turn_routed','assistant_private_metrics','persist']);
});

test('agente requiere consentimiento, aprobación y clave diferente',async t=>{
  const s=setup(t,{agent:true,approved:false});
  assert.equal((await s.send()).status,409);
  assert.equal((await s.send({...s.body,synthetic:false,agent:true})).status,503);
  assert.ok(!s.calls.includes('provider'));
});
test('agente no permite reutilizar clave de prototipo',async t=>{
  const s=setup(t,{agent:true,approved:true,sameKey:true});
  assert.equal((await s.send({...s.body,synthetic:false,agent:true})).status,503);
  assert.ok(!s.calls.includes('provider'));
});
test('agente usa clave paga, turno aislado, evidencia y métricas',async t=>{
  const s=setup(t,{agent:true,approved:true,question:'Mencioná los ingredientes del negocio'});
  const response=await s.send({...s.body,synthetic:false,agent:true});
  assert.equal(response.status,200);
  assert.match(await response.text(),/Evidencia DEV/);
  assert.ok(s.calls.includes('assistant_begin_turn_routed'));
  assert.ok(s.calls.includes('provider'));
  assert.equal(s.writes[0].p_tool_invocations[0].classification,'business-agent-v1');
  assert.match(s.writes[0].p_answer,/Evidencia DEV/);
});
test('ruta gratuita dinámica: ventas naturales usan Gemini gratuito y auditoría ficticia',async t=>{
 const s=setup(t,{syntheticAgent:true,question:'Cuánto vendimos en noviembre'});
 const response=await s.send({...s.body,syntheticAgent:true});assert.equal(response.status,200);
 assert.match(await response.text(),/Agente ficticio DEV/);await Promise.all(s.tasks.map(fn=>fn()));
 assert.ok(!s.calls.includes('assistant_private_metrics'));assert.ok(s.calls.includes('assistant_begin_turn'));
 assert.deepEqual(s.writes[0].p_tool_invocations,[{classification:'synthetic-agent-v2'}]);
});
test('ruta gratuita dinámica: no habilitada o fuera de DEV no inicia turno',async t=>{
 const s=setup(t,{syntheticAgent:true,nonDevSynthetic:true});
 assert.equal((await s.send({...s.body,syntheticAgent:true})).status,503);
 assert.ok(!s.calls.includes('provider'));
});
test('ruta gratuita dinámica: no puede reabrir una conversación privada',async t=>{
 const s=setup(t,{syntheticAgent:true,beginError:{code:'42501'}});
 const response=await s.send({...s.body,syntheticAgent:true});assert.ok(response.status>=400);
 assert.ok(!s.calls.includes('provider'));
});

test('SSE envía partes ficticias después de confirmar el guardado y sin persistirlas todavía',async t=>{
 const s=setup(t,{syntheticAgent:true,visual:true});
 const response=await s.send({...s.body,syntheticAgent:true});
 const events=(await response.text()).split('\n\n').filter(Boolean).map(e=>JSON.parse(e.slice(6)));
 const event=events.find(e=>e.visualizations);
 assert.ok(event);
 assert.equal(event.visualizations.parts[0].data.grossAmountArs,28500);
 assert.ok(events.indexOf(event)<events.findIndex(e=>e.candidates?.[0]?.finishReason));
 assert.equal(s.writes[0].p_status,'completed');
 assert.equal(Object.hasOwn(s.writes[0],'p_visualizations'),false);
});
for(const options of [{saveFailure:true},{providerFailure:true}])test('SSE no entrega visualizaciones al fallar '+Object.keys(options)[0],async t=>{
 const s=setup(t,{syntheticAgent:true,visual:true,...options});
 const response=await s.send({...s.body,syntheticAgent:true});
 assert.doesNotMatch(await response.text(),/"visualizations"/);
});

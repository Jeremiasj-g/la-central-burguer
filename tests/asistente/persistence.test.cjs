/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const {randomUUID}=require('node:crypto');
const sourceSchema=loadSource('src/features/asistente/knowledge/knowledge-source.schema.ts');
const mapper=loadSource('src/features/asistente/mappers/assistant.mapper.ts',{'../knowledge/knowledge-source.schema':sourceSchema,'../business/business-origin':loadSource('src/features/asistente/business/business-origin.ts')});
const schemas=loadSource('src/features/asistente/schemas/assistant.schema.ts');
const id=randomUUID(),owner=randomUUID(),userId=randomUUID(),assistantId=randomUUID();
const row={id,owner_id:owner,title:'QA sintético',model:null,pinned:false,archived_at:null,
  created_at:'2026-12-16T12:00:00+00:00',updated_at:'2026-12-16T12:01:00+00:00'};
const conversation=mapper.mapConversation(row);
const question={id:userId,conversation_id:id,position:0,role:'user',parts:[{type:'text',text:'Consulta'}],status:'completed',metadata:{}};
const answer={id:assistantId,conversation_id:id,position:1,role:'assistant',parts:[{type:'text',text:'A'},{type:'text',text:'B'}],status:'completed',metadata:{}};
const input={conversationId:id,userMessageId:userId,assistantMessageId:assistantId,expectedTail:null,position:0,question:'QA',answer:'680000',status:'completed'};
test('mapear conversación conserva su identidad y fecha',()=>{assert.equal(conversation.id,id);assert.equal(conversation.updatedAt,row.updated_at);assert.equal(conversation.title,row.title);});
test('agrupar historial en la zona Argentina, incluso cambio de día UTC',()=>{
  const now=new Date('2026-12-17T01:00:00Z'); // 16 de diciembre, 22:00 local.
  assert.equal(mapper.conversationGroup('2026-12-16T03:01:00Z',now),'Hoy');
  assert.equal(mapper.conversationGroup('2026-12-16T02:59:00Z',now),'Ayer');
  assert.equal(mapper.conversationGroup('2026-12-10T12:00:00Z',now),'Últimos 7 días');
  assert.equal(mapper.conversationGroup('2026-11-30T12:00:00Z',now),'Anteriores');
});
test('reconstruir turnos ordenados y conservar identificador de versión',()=>{
  const chat=mapper.mapConversationChat(conversation,[question,answer,{...question,id:randomUUID(),position:2,parts:[{type:'text',text:'Segunda'}]},{...answer,id:'last',position:3,status:'interrupted',metadata:{error:'Detenida'}}]);
  assert.equal(chat.question,'Segunda');assert.equal(chat.answer,'AB');assert.equal(chat.error,'Detenida');
  assert.equal(chat.previous.length,1);assert.equal(chat.previous[0].answer,'AB');assert.equal(chat.previous[0].assistantMessageId,assistantId);assert.equal(chat.tailId,'last');
});
test('rechazar contenido ajeno, desordenado o incompatible',()=>{
  assert.throws(()=>mapper.mapConversationChat(conversation,[question,{...answer,conversation_id:'other'}]));
  assert.throws(()=>mapper.mapConversationChat(conversation,[question]));
  assert.throws(()=>mapper.mapConversationChat(conversation,[question,{...answer,parts:[{type:'file'}]}]));
});
test('validación de turno completo, interrumpido, vacío y límites',()=>{
  assert.ok(schemas.saveTurnSchema.safeParse(input).success);
  assert.ok(schemas.saveTurnSchema.safeParse({...input,answer:'',status:'interrupted',error:'Detenida'}).success);
  assert.ok(!schemas.saveTurnSchema.safeParse({...input,answer:''}).success);
  assert.ok(!schemas.saveTurnSchema.safeParse({...input,question:'x'.repeat(3001)}).success);
  assert.ok(!schemas.saveTurnSchema.safeParse({...input,position:1}).success);
  assert.ok(!schemas.saveTurnSchema.safeParse({...input,userMessageId:assistantId}).success);
});
test('inicio de turno no acepta contexto ni respuesta del navegador',()=>{
  const turn={conversationId:id,userMessageId:userId,assistantMessageId:assistantId,expectedTail:null,position:0,question:'QA'};
  assert.ok(schemas.beginTurnSchema.safeParse({...turn,synthetic:true}).success);
  assert.ok(!schemas.beginTurnSchema.safeParse({...turn,synthetic:true,history:[]}).success);
  assert.ok(!schemas.beginTurnSchema.safeParse({...turn,synthetic:true,answer:'QA'}).success);
  assert.ok(!schemas.beginTurnSchema.safeParse({...turn,synthetic:true,position:2000}).success);
  assert.ok(!schemas.contextSchema.safeParse(Array(7).fill({question:'Q',answer:'A'})).success);
});
const beginInput={conversationId:id,userMessageId:userId,assistantMessageId:assistantId,expectedTail:null,position:0,question:'QA'};
function geminiService(session) {
  return loadSource('src/features/asistente/services/gemini.ts',{
    '../visualizations/visualization.schema':loadSource('src/features/asistente/visualizations/visualization.schema.ts'),
    '@/lib/supabase/client':{getSupabaseBrowserClient:()=>({auth:{getSession:async()=>({data:{session}})}})}
  });
}
test('stream rechaza una sesión que cambió antes de enviar contexto',async()=>{
  const svc=geminiService({user:{id:'another'},access_token:'synthetic'});
  await assert.rejects(svc.streamGemini(beginInput,new AbortController().signal,()=>{},owner),/sesión/);
});
test('stream sin evento final no se considera exitoso',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('data: {"candidates":[{"content":{"parts":[{"text":"Parcial"}]}}]}\n\n'));
  const svc=geminiService({user:{id:owner},access_token:'synthetic'});
  let partial='';
  await assert.rejects(svc.streamGemini(beginInput,new AbortController().signal,text=>partial+=text,owner),/antes de completarse/);
  assert.equal(partial,'Parcial');
});
test('stream con evento de finalización devuelve el texto',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('data: {"candidates":[{"content":{"parts":[{"text":"QA"}]}}]}\n\ndata: {"candidates":[{"finishReason":"STOP"}]}\n\n'));
  const svc=geminiService({user:{id:owner},access_token:'synthetic'});
  let text='';
  await svc.streamGemini(beginInput,new AbortController().signal,fragment=>text+=fragment,owner);
  assert.equal(text,'QA');
});

test('el request sólo incluye identificadores y pregunta, no historia',async t=>{
  t.mock.method(globalThis,'fetch',async (_url,options)=>{
    assert.deepEqual(JSON.parse(options.body),{...beginInput,synthetic:true});
    return new Response('data: {"candidates":[{"content":{"parts":[{"text":"QA"}]}}]}\n\ndata: {"candidates":[{"finishReason":"STOP"}]}\n\n');
  });
  await geminiService({user:{id:owner},access_token:'synthetic'}).streamGemini(beginInput,new AbortController().signal,()=>{},owner);
});
test('mapper identifica turno pendiente recuperable',()=>{
  const chat=mapper.mapConversationChat(conversation,[question,{...answer,parts:[],status:'pending'}]);
  assert.equal(chat.pending,true);assert.match(chat.error,/pendiente/);
});

test('mapper recupera evidencia versionada, distingue ausencia y descarta metadata inválida',()=>{
  const source={id:'demo-recetas-01',title:'Receta ficticia',version:1,classification:'synthetic',source:'Guía de ensayo',content:'Contenido de prueba'};
  const map=knowledge_sources=>mapper.mapConversationChat(conversation,[question,{...answer,knowledge_sources}]);
  assert.deepEqual(map([source]).knowledgeSources,[source]);
  assert.deepEqual(map([]).knowledgeSources,[]);
  assert.equal(map(null).knowledgeSources,undefined);
  assert.equal(map([{...source,classification:'private'}]).knowledgeSources,undefined);
  assert.equal(map([source,source]).knowledgeSources,undefined);
  const chat=mapper.mapConversationChat(conversation,[question,{...answer,knowledge_sources:[source]},{...question,id:randomUUID(),position:2},{...answer,id:randomUUID(),position:3,knowledge_sources:[]}]);
  assert.deepEqual(chat.previous[0].knowledgeSources,[source]);
  assert.deepEqual(chat.knowledgeSources,[]);
});

test('mapper conserva aislamiento del chat y etiqueta de origen privado',()=>{
  const c=mapper.mapConversation({...row,private_only:true});
  const chat=mapper.mapConversationChat(c,[question,{...answer,metadata:{origin:'private'},knowledge_sources:[]}]);
  assert.equal(chat.privateOnly,true);assert.equal(chat.origin,'private');assert.equal(chat.knowledgeSources,undefined);
});

test('cliente valida el evento visual estructurado sin modificar el texto y sólo en modo ficticio',async t=>{
 const data={kind:'summary',classification:'synthetic',source:'synthetic-business-v2 · escenario ficticio',currency:'ARS',from:'2026-11-01',to:'2026-11-30',grossAmountArs:28500,validOrders:2,cancelledOrders:0,linkedCustomers:2,unlinkedOrders:0};
 const visualizations={version:1,parts:[{type:'sales-summary',invocation:1,data}]};
 let event=visualizations;
 t.mock.method(globalThis,'fetch',async()=>new Response('data: '+JSON.stringify({candidates:[{content:{parts:[{text:'QA'}]}}]})+'\n\ndata: '+JSON.stringify({visualizations:event})+'\n\ndata: '+JSON.stringify({candidates:[{finishReason:'STOP'}]})+'\n\n'));
 const svc=geminiService({user:{id:owner},access_token:'synthetic'});
 let text='';
 assert.deepEqual(await svc.streamGemini(beginInput,new AbortController().signal,s=>text+=s,owner,false,false,true),visualizations);
 assert.equal(text,'QA');
 assert.equal(await svc.streamGemini(beginInput,new AbortController().signal,()=>{},owner),null);
 event={...visualizations,version:2};
 assert.equal(await svc.streamGemini(beginInput,new AbortController().signal,()=>{},owner,false,false,true),null);
});

/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const sourceSchema=loadSource('src/features/asistente/knowledge/knowledge-source.schema.ts');
const mapper=loadSource('src/features/asistente/mappers/assistant.mapper.ts',{'../knowledge/knowledge-source.schema':sourceSchema,'../business/business-origin':loadSource('src/features/asistente/business/business-origin.ts')});
const schemas=loadSource('src/features/asistente/schemas/assistant.schema.ts');
function service(data,error,onRpc){
  return loadSource('src/features/asistente/services/assistant-conversations.service.ts',{
    '@/lib/supabase/client':{getSupabaseBrowserClient:()=>({rpc:(...args)=>{
      onRpc(...args);
      return {abortSignal:signal=>{assert.ok(signal instanceof AbortSignal);return Promise.resolve({data,error});}};
    }})},
    '../mappers/assistant.mapper':mapper,'../schemas/assistant.schema':schemas,
  });
}
const signal=new AbortController().signal;
const rows=Array.from({length:51},(_,index)=>({
  id:String(index),title:'QA '+index,pinned:index===0,archived_at:null,updated_at:'2026-12-17T10:00:00.123456+00:00'
}));
test('historial busca en servidor, limita a 50 y usa el último resultado visible como cursor',async()=>{
  const svc=service(rows,null,(method,args)=>{
    assert.equal(method,'assistant_list_history');
    assert.deepEqual(args,{p_owner_id:'owner',p_query:'Árbol %_',p_archived:false,p_after_pinned:null,p_after_updated_at:null,p_after_id:null});
  });
  const result=await svc.listConversations('owner',' Árbol %_ ',null,signal);
  assert.equal(result.items.length,50);
  assert.equal(result.nextCursor.id,'49');
  assert.equal(result.nextCursor.updatedAt,rows[49].updated_at);
});
test('segunda página conserva búsqueda y cursor exacto sin convertir fecha a milisegundos',async()=>{
  const cursor={id:'49',pinned:false,updatedAt:rows[49].updated_at};
  const svc=service([rows[50]],null,(_method,args)=>assert.deepEqual(args,{
    p_owner_id:'owner',p_query:'QA',p_archived:false,p_after_pinned:false,p_after_updated_at:cursor.updatedAt,p_after_id:'49'
  }));
  const result=await svc.listConversations('owner','QA',cursor,signal);
  assert.equal(result.items.length,1);assert.equal(result.nextCursor,null);
});
test('historial vacío y falla de permisos no se confunden',async()=>{
  assert.deepEqual(await service([],null,()=>{}).listConversations('owner','ninguno',null,signal),{items:[],nextCursor:null});
  await assert.rejects(service(null,{code:'42501'},()=>{}).listConversations('owner','',null,signal),/permisos/);
});

test('archivados respetan el mismo cursor de búsqueda',async()=>{
  const svc=service([],null,(method,args)=>{assert.equal(method,'assistant_list_history');assert.equal(args.p_archived,true);});
  await svc.listConversations('owner','',null,signal,true);
});
test('acciones explícitas se envían con el propietario, sin confiar en el navegador para autorizar',async()=>{
  const svc=service(true,null,(method,args)=>assert.deepEqual([method,args],['assistant_manage_conversation',{
    p_owner_id:'owner',p_conversation_id:'chat',p_action:'rename',p_title:'Nuevo título'
  }]));
  await svc.manageConversation('owner','chat','rename',' Nuevo título ');
});
test('acción de historial fallida no puede reportar éxito',async()=>{
  await assert.rejects(service(false,null,()=>{}).manageConversation('owner','chat','archive'),/No se pudo/);
  await assert.rejects(service(null,{code:'42501'},()=>{}).manageConversation('owner','chat','delete'),/permisos/);
  await assert.rejects(service(true,null,()=>{throw Error('No debe consultar');}).manageConversation('owner','chat','rename',''),/título/);
});

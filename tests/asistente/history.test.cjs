/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const mapper=loadSource('src/features/asistente/mappers/assistant.mapper.ts');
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
    assert.equal(method,'assistant_list_conversations');
    assert.deepEqual(args,{p_owner_id:'owner',p_query:'Árbol %_',p_after_pinned:null,p_after_updated_at:null,p_after_id:null});
  });
  const result=await svc.listConversations('owner',' Árbol %_ ',null,signal);
  assert.equal(result.items.length,50);
  assert.equal(result.nextCursor.id,'49');
  assert.equal(result.nextCursor.updatedAt,rows[49].updated_at);
});
test('segunda página conserva búsqueda y cursor exacto sin convertir fecha a milisegundos',async()=>{
  const cursor={id:'49',pinned:false,updatedAt:rows[49].updated_at};
  const svc=service([rows[50]],null,(_method,args)=>assert.deepEqual(args,{
    p_owner_id:'owner',p_query:'QA',p_after_pinned:false,p_after_updated_at:cursor.updatedAt,p_after_id:'49'
  }));
  const result=await svc.listConversations('owner','QA',cursor,signal);
  assert.equal(result.items.length,1);assert.equal(result.nextCursor,null);
});
test('historial vacío y falla de permisos no se confunden',async()=>{
  assert.deepEqual(await service([],null,()=>{}).listConversations('owner','ninguno',null,signal),{items:[],nextCursor:null});
  await assert.rejects(service(null,{code:'42501'},()=>{}).listConversations('owner','',null,signal),/permisos/);
});

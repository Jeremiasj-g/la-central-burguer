/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const base='src/features/asistente/knowledge/';
const corpus=loadSource(base+'synthetic-corpus.server.ts',{'server-only':{}});
const config=loadSource(base+'knowledge-embedding-config.ts');
const retrieval=loadSource(base+'knowledge-retrieval.server.ts',{'server-only':{},'./synthetic-corpus.server':corpus});
const context=loadSource(base+'knowledge-context.server.ts',{'server-only':{},'./knowledge-retrieval.server':retrieval});
const row=(module,score=0.9,version=1)=>({id:'demo-'+module+'-01',score,version});
const embedding=Array.from({length:768},(_,i)=>i===0?1:0);
function setup(t,{fts=[],vector=[],count=6,fail,embedValue=embedding}={}){
  t.mock.method(console,'info',()=>{});
  const calls=[];
  const db={rpc:(name,args)=>({abortSignal:async signal=>{
    calls.push(name);assert.ok(signal instanceof AbortSignal);
    if(name.endsWith('_text')) return fail==='fts'?{error:{code:'broken'}}:{data:{matches:fts,indexed_count:count,document_count:6}};
    assert.equal(JSON.parse(args.p_embedding).length,768);
    assert.equal(args.p_min_similarity,0.65);
    return fail==='vector'?{error:{code:'broken'}}:{data:vector};
  }})};
  const hybrid=loadSource(base+'knowledge-hybrid.server.ts',{'server-only':{},'./synthetic-corpus.server':corpus,'./knowledge-retrieval.server':retrieval,
    './knowledge-context.server':context,'./knowledge-embedding-config':config,
    '@ai-sdk/google':{createGoogleGenerativeAI:()=>({embeddingModel:id=>id})},
    ai:{embed:async options=>{calls.push('embed');assert.equal(options.model,config.EMBEDDING_MODEL);assert.equal(options.providerOptions.google.taskType,'RETRIEVAL_QUERY');assert.equal(options.providerOptions.google.outputDimensionality,768);assert.equal(options.maxRetries,0);if(fail==='embed')throw Error('provider');return {embedding:embedValue,usage:{tokens:4}};}}
  });
  const run=q=>hybrid.prepareHybridKnowledge(q,db,'test-secret',new AbortController().signal);
  return {run,calls,hybrid};
}
test('RRF conserva orden, deduplica y descarta identidades/versiones ajenas',t=>{
  const {hybrid}=setup(t);
  const results=hybrid.fuseKnowledge([{candidates:[row('pedidos'),row('inventado'),row('pedidos'),row('cobros',0.9,999),row('recetas')],weight:2},{candidates:[row('recetas'),row('pedidos')],weight:1}]);
  assert.deepEqual(results.map(f=>f.id),['demo-pedidos-01','demo-recetas-01']);
});
test('FTS y vector combinados con lexical y fuentes canónicas',async t=>{
  const {run,calls}=setup(t,{fts:[row('promociones',0.8),row('catalogo',0.1)],vector:[row('promociones',0.85),row('cobros',0.83),row('recetas',0.69)]});
  const result=await run('promoción Cometa');
  assert.deepEqual(result.sources.map(s=>s.id),['demo-promociones-01','demo-cobros-01']);
  assert.deepEqual(calls,['assistant_knowledge_search_text','embed','assistant_knowledge_search_vector']);
  assert.equal(result.sources[0].content,corpus.syntheticCorpus[2].content);
});
test('semántica sin términos comunes sólo incorpora evidencia sobre umbral inicial',async t=>{
  const {run}=setup(t,{vector:[row('recetas',0.81),row('pedidos',0.71)]});
  assert.deepEqual((await run('cocinar ese ejemplo')).sources.map(s=>s.id),['demo-recetas-01']);
});
test('índice incompleto: usa FTS sin consumir embeddings',async t=>{
  const {run,calls}=setup(t,{count:0,fts:[row('cobros',0.8)]});
  assert.equal((await run('remanente de la deuda')).sources[0].id,'demo-cobros-01');
  assert.deepEqual(calls,['assistant_knowledge_search_text']);
});
test('FTS débil no añade fuentes a una pregunta ajena',async t=>{
  const {run}=setup(t,{fts:[row('pedidos',0.325),row('recetas',0.3)],vector:[row('pedidos',0.72)]});
  assert.deepEqual((await run('¿Estás preparado para ayudar?')).sources,[]);
});
for(const fail of ['fts','embed','vector'])test('fallback cuando falla '+fail,async t=>{
  const {run}=setup(t,{fail,fts:[row('promociones',0.8)]});
  assert.deepEqual((await run('promoción Cometa')).sources.map(s=>s.id),['demo-promociones-01']);
});
test('vector incorrecto se descarta sin consultar pgvector',async t=>{
  const {run,calls}=setup(t,{embedValue:[1,2]});
  assert.deepEqual((await run('promoción Cometa')).sources.map(s=>s.id),['demo-promociones-01']);
  assert.deepEqual(calls,['assistant_knowledge_search_text','embed']);
  assert.equal(config.validEmbedding(Array(768).fill(0)),false);
  assert.equal(config.validEmbedding(Array(768).fill(NaN)),false);
});

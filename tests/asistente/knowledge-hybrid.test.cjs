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
function setup(t,{fts=[],vector=[],count=corpus.syntheticCorpus.length,fail,embedValue=embedding,embedTokens=4}={}){
  t.mock.method(console,'info',()=>{});
  const calls=[];
  const db={rpc:(name,args)=>({abortSignal:async signal=>{
    calls.push(name);assert.ok(signal instanceof AbortSignal);
    if(name.endsWith('_text')) return fail==='fts'?{error:{code:'broken'}}:{data:{matches:fts,indexed_count:count,document_count:corpus.syntheticCorpus.length}};
    assert.equal(JSON.parse(args.p_embedding).length,768);
    assert.equal(name,'assistant_knowledge_vector_candidates');
    assert.equal(Object.hasOwn(args,'p_min_similarity'),false);
    return fail==='vector'?{error:{code:'broken'}}:{data:vector};
  }})};
  const hybrid=loadSource(base+'knowledge-hybrid.server.ts',{'server-only':{},'./synthetic-corpus.server':corpus,'./knowledge-retrieval.server':retrieval,
    './knowledge-context.server':context,'./knowledge-embedding-config':config,
    '@ai-sdk/google':{createGoogleGenerativeAI:()=>({embeddingModel:id=>id})},
    ai:{embed:async options=>{calls.push('embed');assert.equal(options.model,config.EMBEDDING_MODEL);assert.equal(options.providerOptions.google.taskType,'RETRIEVAL_QUERY');assert.equal(options.providerOptions.google.outputDimensionality,768);assert.equal(options.maxRetries,0);if(fail==='embed')throw Error('provider');return {embedding:embedValue,usage:{tokens:embedTokens}};}}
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
  assert.deepEqual(calls,['assistant_knowledge_search_text','embed','assistant_knowledge_vector_candidates']);
  assert.equal(result.sources[0].content,corpus.syntheticCorpus[2].content);
});
test('semántica sin términos comunes aplica el umbral calibrado',async t=>{
  const {run}=setup(t,{vector:[row('recetas',0.81),row('pedidos',0.69)]});
  assert.deepEqual((await run('cocinar ese ejemplo')).sources.map(s=>s.id),['demo-recetas-01']);
});
test('índice incompleto: usa FTS sin consumir embeddings',async t=>{
  const {run,calls}=setup(t,{count:0,fts:[row('cobros',0.8)]});
  assert.equal((await run('remanente de la deuda')).sources[0].id,'demo-cobros-01');
  assert.deepEqual(calls,['assistant_knowledge_search_text']);
});
test('FTS débil no añade fuentes a una pregunta ajena',async t=>{
  const {run}=setup(t,{fts:[row('pedidos',0.325),row('recetas',0.3)],vector:[row('pedidos',0.69)]});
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

test('diagnóstico conserva candidatos débiles, explica descarte y no cambia el umbral activo',async t=>{
  const {run,hybrid,calls}=setup(t,{fts:[row('pedidos',0.30)],vector:[row('promociones',0.62),row('pedidos',0.47),row('inventado',0.99)]});
  const result=await run('¿Cuánto se ahorra en la compra imaginaria?');
  assert.deepEqual(result.sources,[]);
  assert.equal(result.retrievalCandidates.vector.length,2);
  const baseline=hybrid.selectKnowledge(result.retrievalCandidates);
  assert.equal(baseline.diagnostics.vector[0].decision,'below_threshold');
  assert.equal(baseline.diagnostics.vector[0].threshold,0.70);
  const alternative=hybrid.selectKnowledge(result.retrievalCandidates,{fts:0.4,supported:0.55,semantic:0.6});
  assert.deepEqual(alternative.fragments.map(f=>f.id),['demo-promociones-01']);
  assert.equal(alternative.diagnostics.vector[0].decision,'selected');
  assert.equal(calls.filter(x=>x==='embed').length,1);
});
test('diagnóstico distingue candidato aceptado fuera de top 3',t=>{
  const {hybrid}=setup(t);
  const result=hybrid.selectKnowledge({lexical:[],fts:[],vector:['catalogo','recetas','pedidos','cobros'].map(m=>row(m,0.9))});
  assert.equal(result.fragments.length,3);
  assert.equal(result.diagnostics.vector.filter(x=>x.decision==='outside_top3').length,1);
});
test('perfil de calibración top1 exige ventaja sobre segundo y no altera selección activa',t=>{
  const {hybrid}=setup(t);
  const raw={lexical:[],fts:[],vector:[row('promociones',0.62),row('pedidos',0.58)]};
  const profile={fts:0.4,supported:0.60,semantic:0.55,semanticTopOnly:true,minLead:0.05};
  assert.deepEqual(hybrid.selectKnowledge(raw,profile).fragments,[]);
  assert.equal(hybrid.selectKnowledge(raw,profile).diagnostics.vector[0].decision,'semantic_rank_gate');
  raw.vector[1].score=0.55;
  assert.deepEqual(hybrid.selectKnowledge(raw,profile).fragments.map(f=>f.id),['demo-promociones-01']);
  assert.deepEqual(hybrid.selectKnowledge(raw).fragments,[]);
});

test('sem70 es el perfil activo: umbrales inclusivos y respaldo sólo de FTS aceptado o lexical',t=>{
  const {hybrid}=setup(t);
  assert.deepEqual(hybrid.DEFAULT_THRESHOLDS,{fts:0.4,supported:0.60,semantic:0.70});
  const raw={lexical:[row('recetas',1)],fts:[row('cobros',0.4),row('pedidos',0.39)],vector:[row('promociones',0.70),row('recetas',0.60),row('cobros',0.5999),row('pedidos',0.6999)]};
  const {diagnostics}=hybrid.selectKnowledge(raw);
  assert.deepEqual(diagnostics.vector.map(x=>[x.threshold,x.accepted]),[[0.7,true],[0.6,true],[0.6,false],[0.7,false]]);
});
test('consulta de compra imaginaria: el perfil calibrado sigue absteniéndose con los scores medidos',t=>{
  const {hybrid}=setup(t);
  const raw={lexical:[],fts:[row('pedidos',0.303964)],vector:[row('promociones',0.683039),row('reportes',0.671611),row('cobros',0.655166)]};
  assert.deepEqual(hybrid.selectKnowledge(raw).fragments,[]);
});

test('consumo de embeddings: conserva enteros válidos y no inventa un cero si falta el dato',()=>{
  for(const v of [0,4,100])assert.equal(config.normalizeEmbeddingTokens(v),v);
  for(const v of [NaN,undefined,null,Infinity,-1,1.5,'4',Number.MAX_SAFE_INTEGER+1])assert.equal(config.normalizeEmbeddingTokens(v),null);
});
test('la recuperación híbrida sigue funcionando si Gemini no informa tokens',async t=>{
  const {run,calls}=setup(t,{embedTokens:NaN,vector:[row('recetas',0.81)]});
  const result=await run('cocinar ese ejemplo');
  assert.deepEqual(result.sources.map(s=>s.id),['demo-recetas-01']);
  assert.ok(calls.includes('assistant_knowledge_vector_candidates'));
  const telemetry=console.info.mock.calls.map(call=>call.arguments).find(args=>args[0]==='[assistant.retrieval]');
  assert.equal(JSON.parse(telemetry[1]).embeddingTokens,null);
});

/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const {cases,exploratory}=require('./fixtures/knowledge-evaluation.cjs');
const corpus=loadSource('src/features/asistente/knowledge/synthetic-corpus.server.ts',{'server-only':{}});
const retrieval=loadSource('src/features/asistente/knowledge/knowledge-retrieval.server.ts',{
  'server-only':{},'./synthetic-corpus.server':corpus,
});
const {prepareKnowledge}=loadSource('src/features/asistente/knowledge/knowledge-context.server.ts',{
  'server-only':{},'./knowledge-retrieval.server':retrieval,
});
const {retrieveSyntheticKnowledge}=retrieval;

function evaluate(dataset){
  let totalExpected=0,totalReturned=0,truePositive=0,top1=0,positive=0,exact=0,negative=0,abstain=0;
  const misses=[];
  for(const {question,expected} of dataset){
    const ids=retrieveSyntheticKnowledge(question).map(match=>match.fragment.id);
    const relevant=ids.filter(id=>expected.includes(id)).length;
    totalExpected+=expected.length;totalReturned+=ids.length;truePositive+=relevant;
    if(expected.length){positive++;top1+=Number(expected.includes(ids[0]));}
    else{negative++;abstain+=Number(ids.length===0);}
    if(ids.length===expected.length&&relevant===expected.length)exact++;
    else misses.push({question,expected,actual:ids});
  }
  return {
    cases:dataset.length,exact,top1,positive,abstain,negative,
    precision:totalReturned?truePositive/totalReturned:0,
    recall:totalExpected?truePositive/totalExpected:0,misses,
  };
}

test('RAG: regresión de 34 consultas sintéticas etiquetadas y abstención',t=>{
  const result=evaluate(cases);
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.exact,34);
  assert.equal(result.top1,result.positive);
  assert.equal(result.abstain,result.negative);
  assert.equal(result.recall,1);
  assert.equal(result.precision,1);
});

test('RAG: evaluación exploratoria y límites de generalización',t=>{
  const result=evaluate(exploratory);
  t.diagnostic(JSON.stringify(result));
  // La medición exploratoria sirve para detectar retrocesos, no exigir 100% ni
  // afirmar que coincidencia textual equivale a exactitud del modelo.
  assert.ok(result.recall>=0.5);
  assert.ok(result.precision>=0.85);
  assert.ok(result.exact>=12);
  assert.equal(result.abstain,result.negative);
});

test('RAG: frases contiguas, sin disparar una coincidencia por palabras aisladas',()=>{
  assert.deepEqual(retrieveSyntheticKnowledge('¿qué oferta laboral es mejor?'),[]);
  assert.deepEqual(retrieveSyntheticKnowledge('¿qué artículos de la Constitución conocés?'),[]);
  assert.ok(retrieveSyntheticKnowledge('oferta ficticia').some(x=>x.fragment.id==='demo-promociones-01'));
});

test('RAG: el sobre al proveedor contiene solamente fuentes exactas del corpus',()=>{
  for(const {question} of [...cases,...exploratory]){
    const {sources,providerMessage}=prepareKnowledge(question);
    const envelope=JSON.parse(providerMessage);
    assert.deepEqual(envelope,{question,knowledge:sources});
    assert.ok(sources.length<=3);
    for(const source of sources){
      const original=corpus.syntheticCorpus.find(item=>item.id===source.id);
      assert.ok(original);
      assert.deepEqual(source,{id:original.id,title:original.title,version:original.version,source:original.source,classification:'synthetic',content:original.content});
    }
  }
});

test('RAG: latencia local de recuperación y tamaño del contexto, sin llamar al modelo',t=>{
  const dataset=[...cases,...exploratory];
  // Calentamiento, luego 20 recorridos. Métrica informativa, no un umbral de CI.
  for(const c of dataset)prepareKnowledge(c.question);
  const elapsed=[];let maxBytes=0;
  for(let i=0;i<20;i++){
    for(const c of dataset){
      const start=performance.now();
      const result=prepareKnowledge(c.question);
      elapsed.push(performance.now()-start);
      maxBytes=Math.max(maxBytes,Buffer.byteLength(JSON.stringify(result.sources),'utf8'));
    }
  }
  elapsed.sort((a,b)=>a-b);
  t.diagnostic(JSON.stringify({samples:elapsed.length,p50Ms:elapsed[Math.floor(elapsed.length*.50)],p95Ms:elapsed[Math.floor(elapsed.length*.95)],maxSourcesBytes:maxBytes}));
  assert.ok(maxBytes<=8192);
});

test('RAG: 24 casos ampliados de conocimiento sintético y abstención',t=>{
  const {expanded}=require('./fixtures/knowledge-expanded.cjs');
  const result=evaluate(expanded);
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.exact,expanded.length);
  assert.equal(result.abstain,result.negative);
  assert.equal(result.precision,1);
  assert.equal(result.recall,1);
});

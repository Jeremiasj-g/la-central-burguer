/* eslint-disable @typescript-eslint/no-require-imports -- CLI de evaluación sintética. */
'use strict';
const {loadEnvConfig}=require('@next/env');
const {createClient}=require('@supabase/supabase-js');
const {loadSource}=require('../tests/personal/helpers/load-source.cjs');
const {exploratory}=require('../tests/asistente/fixtures/knowledge-evaluation.cjs');
const base='src/features/asistente/knowledge/';
const corpus=loadSource(base+'synthetic-corpus.server.ts',{'server-only':{}});
const config=loadSource(base+'knowledge-embedding-config.ts');
const lexical=loadSource(base+'knowledge-retrieval.server.ts',{'server-only':{},'./synthetic-corpus.server':corpus});
const context=loadSource(base+'knowledge-context.server.ts',{'server-only':{},'./knowledge-retrieval.server':lexical});

function metrics(results){
  let exact=0,hits=0,retrieved=0,relevant=0,negative=0,abstain=0;
  for(const {ids,expected} of results){
    const match=ids.filter(id=>expected.includes(id)).length;
    hits+=match;retrieved+=ids.length;relevant+=expected.length;
    if(match===ids.length&&match===expected.length)exact++;
    if(!expected.length){negative++;if(!ids.length)abstain++;}
  }
  return {cases:results.length,exact,precision:retrieved?hits/retrieved:0,recall:relevant?hits/relevant:0,abstain,negative};
}
async function main(){
  loadEnvConfig(process.cwd(),true);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/,'');
  const key=process.env.SUPABASE_SECRET_KEY?.trim()||process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const apiKey=process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if(url!==config.KNOWLEDGE_DEV_URL||process.env.NODE_ENV==='production'||!key||!apiKey)throw Error('Requiere las claves existentes y Supabase DEV.');
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.rpc('assistant_knowledge_search_text',{p_query:''}).abortSignal(AbortSignal.timeout(10000));
  if(error||data?.indexed_count!==corpus.syntheticCorpus.length||data?.document_count!==corpus.syntheticCorpus.length)throw Error('Ejecutá primero npm run assistant:knowledge:index.');
  const hybrid=loadSource(base+'knowledge-hybrid.server.ts',{'server-only':{},'./synthetic-corpus.server':corpus,'./knowledge-retrieval.server':lexical,
    './knowledge-context.server':context,'./knowledge-embedding-config':config,ai:await import('ai'),'@ai-sdk/google':await import('@ai-sdk/google')});
  const baseline=[],results=[];
  console.log('Evaluación: 18 consultas sintéticas, máximo 18 solicitudes de embeddings; sin generación de chat.');
  for(const {question,expected} of exploratory){
    baseline.push({ids:lexical.retrieveSyntheticKnowledge(question).map(m=>m.fragment.id),expected});
    const result=await hybrid.prepareHybridKnowledge(question,db,apiKey,new AbortController().signal);
    if(result.retrievalMode!=='hybrid')throw Error('Evaluación incompleta: hubo degradación a '+result.retrievalMode+'. Revisá cuota/conectividad y reintentá.');
    const ids=result.sources.map(s=>s.id);results.push({ids,expected});
    if(ids.length!==expected.length||!ids.every(id=>expected.includes(id)))console.log('Caso '+results.length+': esperado '+expected.join(',')+' / obtenido '+ids.join(','));
    await new Promise(resolve=>setTimeout(resolve,10000));
  }
  console.log(JSON.stringify({lexical:metrics(baseline),hybrid:metrics(results)},null,2));
}
main().catch(error=>{console.error(error instanceof Error?error.message:'No se pudo evaluar.');process.exitCode=1;});

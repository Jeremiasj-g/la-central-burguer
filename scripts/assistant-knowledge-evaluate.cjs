/* eslint-disable @typescript-eslint/no-require-imports -- CLI de evaluación sintética. */
'use strict';
const {loadEnvConfig}=require('@next/env');
const {createClient}=require('@supabase/supabase-js');
const {loadSource}=require('../tests/personal/helpers/load-source.cjs');
const {exploratory,cases}=require('../tests/asistente/fixtures/knowledge-evaluation.cjs');
const {expanded}=require('../tests/asistente/fixtures/knowledge-expanded.cjs');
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
// Alternativas de calibración: no cambian el chat ni requieren embeddings adicionales.
const alternatives=[
  {name:'anterior_sem75',fts:0.4,supported:0.65,semantic:0.75},
  {name:'sem65',fts:0.4,supported:0.55,semantic:0.65},
  {name:'sem60',fts:0.4,supported:0.50,semantic:0.60},
  {name:'sem55',fts:0.4,supported:0.45,semantic:0.55},
  {name:'sem50',fts:0.4,supported:0.40,semantic:0.50},
  {name:'fts50_sem65',fts:0.5,supported:0.55,semantic:0.65},
  {name:'fts35_sem65',fts:0.35,supported:0.55,semantic:0.65},
  {name:'top1_sem60_gap03',fts:0.4,supported:0.60,semantic:0.60,semanticTopOnly:true,minLead:0.03},
  {name:'top1_sem55_gap05',fts:0.4,supported:0.60,semantic:0.55,semanticTopOnly:true,minLead:0.05},
  {name:'top1_sem50_gap05',fts:0.4,supported:0.60,semantic:0.50,semanticTopOnly:true,minLead:0.05},
];
async function main(){
  const args=process.argv.slice(2);
  const single=args.find(arg=>arg.startsWith('--case='));
  if(args.some(arg=>!['--regression','--expanded','--lexical-only'].includes(arg)&&!arg.startsWith('--case='))||
    new Set(args).size!==args.length||args.filter(a=>a.startsWith('--case=')).length>1||
    (args.includes('--expanded')&&args.includes('--regression')))throw Error('Usá --expanded o --regression, opcional --case=N y --lexical-only.');
  const selected=args.includes('--expanded')?expanded:args.includes('--regression')?cases:exploratory;
  const index=single?Number(single.slice(7)):null;
  if(single&&(!Number.isInteger(index)||index<1||index>selected.length))throw Error('Caso fuera de rango (1..'+selected.length+').');
  const dataset=single?[selected[index-1]]:selected;
  if(args.includes('--lexical-only')){
    const rows=dataset.map(({question,expected})=>({question,expected,ids:lexical.retrieveSyntheticKnowledge(question).map(m=>m.fragment.id)}));
    console.table([metrics(rows)]);
    console.table(rows.filter(r=>r.ids.length!==r.expected.length||!r.ids.every(id=>r.expected.includes(id))));
    console.log('Evaluación lexical local; sin Supabase, embeddings ni generación de chat.');
    return;
  }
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
  const profiles=[{name:'actual',...hybrid.DEFAULT_THRESHOLDS},...alternatives];
  const baseline=[],results=new Map(profiles.map(p=>[p.name,[]]));
  console.log('Evaluación: '+dataset.length+' consultas sintéticas, máximo '+dataset.length+' solicitudes de embeddings; sin generación de chat.');
  for(let i=0;i<dataset.length;i++){
    const {question,expected}=dataset[i];
    baseline.push({ids:lexical.retrieveSyntheticKnowledge(question).map(m=>m.fragment.id),expected});
    const result=await hybrid.prepareHybridKnowledge(question,db,apiKey,new AbortController().signal);
    if(result.retrievalMode!=='hybrid')throw Error('Evaluación incompleta: hubo degradación a '+result.retrievalMode+'. Revisá cuota/conectividad y reintentá.');
    for(const profile of profiles){
      const ids=hybrid.selectKnowledge(result.retrievalCandidates,profile).fragments.map(f=>f.id);
      results.get(profile.name).push({ids,expected});
    }
    const ids=result.sources.map(s=>s.id);
    console.log('Caso '+(single?index:i+1)+': esperado '+(expected.join(',')||'ninguno')+' / actual '+(ids.join(',')||'ninguno'));
    if(single)console.table(profiles.map(p=>({perfil:p.name,fuentes:results.get(p.name)[0].ids.join(',')||'ninguna'})));
    if(i<dataset.length-1)await new Promise(resolve=>setTimeout(resolve,10000));
  }
  const rows=profiles.map(p=>({...p,...metrics(results.get(p.name))}));
  console.table([{name:'lexical',...metrics(baseline)},...rows]);
  if(single){console.log('Diagnóstico individual; no permite seleccionar un umbral seguro.');return;}
  const actual=rows[0],lexicalMetrics=metrics(baseline);
  const eligible=rows.slice(1).filter(p=>p.abstain===p.negative && p.recall>Math.max(actual.recall,lexicalMetrics.recall)
    && p.precision>=Math.max(actual.precision,lexicalMetrics.precision,0.85))
    .sort((a,b)=>b.recall-a.recall||b.precision-a.precision||b.exact-a.exact||b.semantic-a.semantic);
  if(actual.exact===dataset.length && actual.precision===1 && actual.recall===1 && actual.abstain===actual.negative){
    console.log('Perfil actual: coincidencia exacta, precisión, cobertura y abstención máximas en este conjunto. No hay margen de mejora aquí; no demuestra calidad fuera del conjunto.');return;
  }
  console.log(eligible.length?'Candidato provisional (no aplicado): '+JSON.stringify(eligible[0])+'; contrastar contra el otro conjunto antes de modificar el chat.'
    :'Ningún perfil mejoró cobertura sin sacrificar precisión y abstención. No cambiar umbrales aún.');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'No se pudo evaluar.');process.exitCode=1;});

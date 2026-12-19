/* eslint-disable @typescript-eslint/no-require-imports -- CLI Node de desarrollo. */
'use strict';
const {loadEnvConfig}=require('@next/env');
const {createClient}=require('@supabase/supabase-js');
const {loadSource}=require('../tests/personal/helpers/load-source.cjs');
const {syntheticCorpus}=loadSource('src/features/asistente/knowledge/synthetic-corpus.server.ts',{'server-only':{}});
const {EMBEDDING_MODEL,EMBEDDING_DIMENSION,KNOWLEDGE_DEV_URL,validEmbedding,normalizeEmbeddingTokens}=loadSource('src/features/asistente/knowledge/knowledge-embedding-config.ts');

async function main(){
  const args=process.argv.slice(2);
  const limitArg=args[0];
  if(args.length>1||(limitArg&&!/^--limit=[1-9][0-9]*$/.test(limitArg)))throw new Error('Usá --limit=1..'+syntheticCorpus.length+' para limitar documentos por ejecución.');
  const limit=limitArg?Number(limitArg.slice(8)):syntheticCorpus.length;
  if(!Number.isInteger(limit)||limit<1||limit>syntheticCorpus.length)throw new Error('Límite fuera de rango.');
  loadEnvConfig(process.cwd(),true);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/,'');
  const key=process.env.SUPABASE_SECRET_KEY?.trim()||process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const apiKey=process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if(url!==KNOWLEDGE_DEV_URL||process.env.NODE_ENV==='production'||!key||!apiKey)throw new Error('Configurá las claves existentes y la URL de Supabase DEV en .env.local.');
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:rows,error}=await db.from('assistant_knowledge_fragments').select('document_id,version,title,source,content,search_terms').abortSignal(AbortSignal.timeout(10000));
  if(error||!rows||rows.length!==syntheticCorpus.length||!syntheticCorpus.every(f=>rows.some(r=>r.document_id===f.id&&r.version===f.version&&r.title===f.title&&r.source===f.source&&r.content===f.content&&r.search_terms===f.keywords.join(' '))))throw new Error('Corpus DEV no coincide con la versión revisada; verificá la migración.');
  const {data:existing,error:readError}=await db.from('assistant_knowledge_embeddings').select('document_id,version').eq('model',EMBEDDING_MODEL).abortSignal(AbortSignal.timeout(10000));
  if(readError||!existing)throw new Error('No se pudo verificar el índice vectorial.');
  const pending=syntheticCorpus.filter(f=>!existing.some(r=>r.document_id===f.id&&r.version===f.version)).slice(0,limit);
  if(!pending.length){console.log('Índice completo: '+syntheticCorpus.length+'/'+syntheticCorpus.length+'. Sin llamadas a Gemini.');return;}
  const {embedMany}=await import('ai');
  const {createGoogleGenerativeAI}=await import('@ai-sdk/google');
  let result;
  try{
    result=await embedMany({model:createGoogleGenerativeAI({apiKey}).embeddingModel(EMBEDDING_MODEL),
      values:pending.map(f=>f.title+'\n'+f.content),
      providerOptions:{google:{outputDimensionality:EMBEDDING_DIMENSION,taskType:'RETRIEVAL_DOCUMENT'}},
      maxRetries:0,abortSignal:AbortSignal.timeout(30000)});
  }catch{throw new Error('Gemini no generó embeddings. Revisá modelo, cuota o conectividad; podés reintentar.');}
  if(result.embeddings.length!==pending.length||!result.embeddings.every(validEmbedding))throw new Error('Dimensiones inválidas; no se guardó ningún vector.');
  const {error:writeError}=await db.from('assistant_knowledge_embeddings').upsert(pending.map((f,i)=>({
    document_id:f.id,version:f.version,model:EMBEDDING_MODEL,embedding:JSON.stringify(result.embeddings[i]),
  })),{onConflict:'document_id,version,model',ignoreDuplicates:true}).abortSignal(AbortSignal.timeout(10000));
  if(writeError)throw new Error('No se confirmó el guardado vectorial. Reintentar es seguro.');
  const {data:status,error:statusError}=await db.rpc('assistant_knowledge_search_text',{p_query:''}).abortSignal(AbortSignal.timeout(10000));
  if(statusError||status?.document_count!==syntheticCorpus.length||!Number.isInteger(status.indexed_count)||status.indexed_count<syntheticCorpus.filter(f=>existing.some(r=>r.document_id===f.id&&r.version===f.version)).length+pending.length)throw new Error('No se confirmó el guardado del índice.');
  const complete=status.indexed_count===syntheticCorpus.length;
  console.log((complete?'Índice completo: ':'Índice parcial: ')+status.indexed_count+'/'+syntheticCorpus.length+'; tokens de embeddings: '+ (normalizeEmbeddingTokens(result.usage?.tokens) ?? 'no informado por el proveedor'));
  if(!complete)console.log('Podés repetir el comando con --limit para completar los faltantes. Hasta entonces el chat usa recuperación lexical/FTS.');
}
main().catch(error=>{console.error(error instanceof Error?error.message:'No se pudo indexar.');process.exitCode=1;});

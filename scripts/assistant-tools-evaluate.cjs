/* eslint-disable @typescript-eslint/no-require-imports -- CLI synthetic evaluation. */
'use strict';
const {loadEnvConfig}=require('@next/env');
const {loadSource}=require('../tests/personal/helpers/load-source.cjs');
const {cases,evaluateToolCase}=require('../tests/asistente/fixtures/tools-evaluation.cjs');
const {streamText,stepCountIs}=require('ai');
const {createGoogleGenerativeAI}=require('@ai-sdk/google');
const fixture=loadSource('src/features/asistente/tools/synthetic-business.server.ts',{'server-only':{}});
const {createAssistantTools,TOOL_INSTRUCTIONS,MAX_TOOL_STEPS}=loadSource('src/features/asistente/tools/assistant-tools.server.ts',{'server-only':{},'./synthetic-business.server':fixture});
const {generateAssistantResponse}=loadSource('src/features/asistente/services/assistant-generation.server.ts');
async function main(){
  loadEnvConfig(process.cwd(),true);
  const key=process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  const model=process.env.ASSISTANT_AI_MODEL||'gemini-3.5-flash-lite';
  if(!key||process.env.NODE_ENV==='production'||!/^gemini-[a-z0-9.-]{1,100}$/.test(model))throw Error('Requiere clave de Gemini local válida y un modelo Gemini de prueba.');
  const args=process.argv.slice(2);
  const match=args[0]?.match(/^--case=(\d+)$/);
  if(args.length>1||(args.length&&!match)||match&&(Number(match[1])<1||Number(match[1])>cases.length))throw Error('Usá sin argumentos o --case=1..'+cases.length);
  const selected=match?[Number(match[1])-1]:cases.map((_,i)=>i);
  console.log('Evaluación sintética: '+selected.length+' casos; máximo '+selected.length*6+' solicitudes de generación incluyendo reintentos. No conecta Supabase ni usa información real.');
  const rows=[];
  for(const i of selected){
    const c=cases[i],audit=[],timeout=AbortSignal.timeout(45000);
    const tools=createAssistantTools({signal:timeout,audit,authorize:async()=>true});
    const result=await generateAssistantResponse({model,contextTurns:0,signal:timeout,timeout,
      createStream:onError=>streamText({model:createGoogleGenerativeAI({apiKey:key})(model),tools,stopWhen:stepCountIs(MAX_TOOL_STEPS),
        prepareStep:({stepNumber})=>stepNumber>=MAX_TOOL_STEPS-1?{toolChoice:'none',activeTools:[]}:undefined,
        system:TOOL_INSTRUCTIONS+' Fecha argentina de evaluación: 2026-12-18. Para esta evaluación exclusivamente, respondé sólo JSON válido, sin Markdown. Para ranking: {"status":"ok","customers":[nombres en orden],"amounts":[importes ARS en orden]}. Para resumen: {"status":"ok","amount":importe ARS,"orders":cantidad,"customers":cantidad}. Para pedido real no disponible: {"status":"unavailable"}. Si falta información: {"status":"clarification"}. No incluyas otros campos.',
        prompt:c.question,maxOutputTokens:2048,maxRetries:0,abortSignal:timeout,onError:({error})=>onError(error)}).fullStream,
      onText:()=>{}});
    const score=evaluateToolCase(c,audit,result.answer);
    rows.push({case:i+1,...score,pass:result.status==='completed'&&score.pass,terminal:result.diagnostics.terminalCode??'ok'});
    if(i!==selected.at(-1))await new Promise(resolve=>setTimeout(resolve,10000));
  }
  console.table(rows);
  const passed=rows.filter(r=>r.pass).length;
  console.log('Casos correctos: '+passed+'/'+rows.length+'. Este conjunto acotado no demuestra calidad general ni evalúa redacción libre.');
  if(passed!==rows.length)process.exitCode=1;
}
main().catch(error=>{console.error('Evaluación detenida: '+(error.message?.startsWith('Requiere')||error.message?.startsWith('Usá')?error.message:'Error inesperado. Revisá configuración y cuota.'));process.exitCode=1;});

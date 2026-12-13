/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');const assert=require('node:assert/strict');const {loadSource}=require('../personal/helpers/load-source.cjs');
const request={id:'request',phone:'3794999001',status:'pending',createdAt:'date',linkedCount:0,phoneMatches:true};
function api(rpc){return loadSource('src/features/clientes/services/customer-history.service.ts',{'@/lib/supabase/client':{getSupabaseBrowserClient:()=>({rpc})}});}
test('solicitud usa exclusivamente la cuenta y el teléfono del servidor',async()=>{
 const calls=[];const s=api(async(name,args)=>{calls.push([name,args]);return {data:request,error:null};});
 assert.equal(await s.requestHistory(),request);await s.getHistoryRequest();assert.deepEqual(calls,[['request_customer_history',undefined],['my_customer_history_request',undefined]]);
});
test('conserva ceros iniciales y devuelve intentos restantes sin anunciar éxito',async()=>{
 let args;const s=api(async(name,input)=>{args=[name,input];return {data:{ok:false,request:{...request,status:'blocked'},remaining:0},error:null};});
 const r=await s.verifyHistory('request','012345');assert.equal(r.ok,false);assert.equal(r.remaining,0);assert.deepEqual(args,['verify_customer_history_code',{p_id:'request',p_code:'012345'}]);
 await assert.rejects(s.verifyHistory('request','12345'),/seis dígitos/);
});
test('acciones administrativas distinguen código y aprobación',async()=>{
 const calls=[];const s=api(async(name,args)=>{calls.push([name,args]);return {data:args.p_action==='generate'?{code:'000123'}:{...request,status:'verified',linkedCount:3},error:null};});
 assert.equal((await s.adminHistoryAction('request','generate')).code,'000123');
 assert.equal((await s.adminHistoryAction('request','approve',' contacto verificado ')).request.linkedCount,3);
 assert.equal(calls[1][1].p_note,'contacto verificado');assert.equal(s.whatsappPhone('3794999001'),'5493794999001');assert.equal(s.whatsappPhone('+5493794999001'),null);
});
test('errores de permisos y cancelaciones obsoletas no se silencian',async()=>{
 await assert.rejects(api(async()=>({error:{message:'No autorizado'}})).requestHistory(),/No autorizado/);
 await assert.rejects(api(async()=>({data:false,error:null})).cancelHistory('request'),/ya no está activa/);
 assert.equal(await api(async()=>({data:null,error:null})).getHistoryRequest(),null);
});

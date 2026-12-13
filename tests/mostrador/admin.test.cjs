/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');const assert=require('node:assert/strict');const {loadSource}=require('../personal/helpers/load-source.cjs');
function service(client){return loadSource('src/features/venta-mostrador/services/venta-mostrador.service.ts',{'@/lib/supabase/client':{getSupabaseBrowserClient:()=>client},'@/lib/config/env':{requireSupabaseConfigured:()=>{}}});}
const draft={customerName:'QA',serviceMode:'takeaway',paymentMethod:'efectivo',requestKey:'key',expectedTotal:10000,items:[{productId:'p',quantity:1}]};
test('guardado de mostrador usa una sola RPC, exige total y conserva versión',async()=>{
 const calls=[];const api=service({rpc:async(name,args)=>{calls.push([name,args]);return {data:{orderId:'a',orderCode:'LCB',total:10000},error:null};}});
 await api.createCounterSale(draft);await api.updateCounterSale('a',{...draft,expectedUpdatedAt:'version'});
 assert.equal(calls.length,2);assert.equal(calls[0][0],'admin_save_counter_sale');assert.equal(calls[0][1].payload.expectedTotal,10000);assert.equal(calls[1][1].payload.orderId,'a');assert.equal(calls[1][1].payload.expectedUpdatedAt,'version');
 await assert.rejects(api.createCounterSale({...draft,expectedTotal:undefined}),/Falta confirmar/);
});
test('historial paginado envía filtros y reconoce pago mixto',async()=>{
 let args;const api=service({rpc:async(name,input)=>{args=[name,input];return {data:{total:11,page:2,rows:[{id:'a',payment_method:'efectivo',payment_preference:'combinado',notes:'Venta mostrador · Comer en el local.',units:3,total:3000,subtotal:3000}]},error:null};}});
 const r=await api.getCounterSales({page:2,filters:{search:' José ',payment:'combinado',sort:'units',descending:false}});
 assert.deepEqual(args,['admin_counter_sales_page',{p_search:'José',p_status:'all',p_payment:'combinado',p_mode:'all',p_sort:'units',p_desc:false,p_page:2}]);assert.equal(r.rows[0].paymentMethod,'combinado');assert.equal(r.rows[0].itemCount,3);assert.equal(r.rows[0].serviceMode,'dine_in');
});
test('no se anuncia éxito ante un error SQL o respuesta inválida',async()=>{await assert.rejects(service({rpc:async()=>({error:{message:'El precio cambió'}})}).createCounterSale(draft),/El precio cambió/);await assert.rejects(service({rpc:async()=>({data:null,error:null})}).createCounterSale(draft),/No se pudo confirmar/);});

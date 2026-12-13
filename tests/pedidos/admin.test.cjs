/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');const assert=require('node:assert/strict');const {loadSource}=require('../personal/helpers/load-source.cjs');
function service(client){
 return loadSource('src/features/pedidos/services/pedidos.service.ts',{
 '@/lib/supabase/client':{getSupabaseBrowserClient:()=>client},
 '@/lib/config/env':{isSupabaseConfigured:()=>true,requireSupabaseConfigured:()=>{}},
 '@/lib/supabase/realtime-subscription':{createSharedRealtimeSubscription:()=>()=>()=>{}},
 '../mappers/pedido.mapper':{mapOrderRow:(row,items)=>({...row,items}),mapOrderItemRow:r=>r,mapHistoryRow:r=>r}
 });
}
test('listado paginado envía filtros literales y mapea los renglones',async()=>{
 let args;const api=service({rpc:async(name,input)=>{args=[name,input];return {data:{total:23,accepted:10,cancelled:2,page:3,rows:[{order:{id:'a'},items:[{id:'i'}]}]},error:null};}});
 const r=await api.getPedidosPage({search:'  José, %  ',status:'aceptado',delivery:'delivery',sort:'total',descending:false,page:3});
 assert.deepEqual(args,['admin_orders_page',{p_search:'José, %',p_status:'aceptado',p_delivery:'delivery',p_sort:'total',p_desc:false,p_page:3}]);
 assert.equal(r.total,23);assert.deepEqual(r.rows,[{id:'a',items:[{id:'i'}]}]);assert.equal(r.page,3);
});
test('listado informa errores y respuestas inválidas',async()=>{
 await assert.rejects(service({rpc:async()=>({error:{message:'Sin permiso'}})}).getPedidosPage(),/Sin permiso/);
 await assert.rejects(service({rpc:async()=>({data:null,error:null})}).getPedidosPage(),/No se pudo recuperar/);
});
test('cancelación verifica versión y evita éxito falso',async()=>{
 const calls=[];const q={update:v=>(calls.push(['update',v]),q),eq:(k,v)=>(calls.push(['eq',k,v]),q),neq:(k,v)=>(calls.push(['neq',k,v]),q),select:k=>(calls.push(['select',k]),q),maybeSingle:async()=>({data:null,error:null})};
 await assert.rejects(service({from:()=>q}).cancelPedido('a','version'),/cambió o ya fue cancelado/);
 assert.deepEqual(calls,[['update',{status:'cancelado'}],['eq','id','a'],['neq','status','cancelado'],['eq','updated_at','version'],['select','id']]);
});

const {mapOrderRow}=loadSource('src/features/pedidos/mappers/pedido.mapper.ts');
test('conserva la preferencia de pago mixto sin inferirla del medio de pago legado',()=>{
 const row={id:'a',payment_method:'efectivo',subtotal:10000,total:10000,delivery_cost:0};
 assert.equal(mapOrderRow({...row,payment_preference:'combinado'}).paymentPreference,'combinado');
 assert.equal(mapOrderRow({...row,payment_preference:'combinado'}).paymentMethod,'efectivo');
 for(const preference of ['efectivo','transferencia','pedidosya'])assert.equal(mapOrderRow({...row,payment_preference:preference}).paymentPreference,preference);
 for(const preference of [null,undefined,'invalid'])assert.equal(mapOrderRow({...row,payment_preference:preference}).paymentPreference,undefined);
});

/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');const assert=require('node:assert/strict');const {loadSource}=require('../personal/helpers/load-source.cjs');
function service(client){return loadSource('src/features/clientes/services/customer-crm.service.ts',{'@/lib/supabase/client':{getSupabaseBrowserClient:()=>client}});}
test('directorio paginado conserva filtros, orden y tipo de cliente',async()=>{
 let call;const api=service({rpc:async(name,args)=>{call=[name,args];return {data:{rows:[],total:0,page:1,registered:3,commercial:173},error:null};}});
 const result=await api.getDirectoryPage({kind:'commercial',search:' José, % ',activity:'repeat',sort:'amount',descending:true,page:2});
 assert.deepEqual(call,['admin_customer_directory_page',{p_kind:'commercial',p_search:'José, %',p_activity:'repeat',p_sort:'amount',p_desc:true,p_page:2}]);assert.equal(result.commercial,173);
});
test('ficha consulta identidad explícita y filtros de ambas tablas',async()=>{
 let call;const api=service({rpc:async(name,args)=>{call=[name,args];return {data:{summary:{purchases:1},orders:[],products:[]},error:null};}});
 await api.getCustomerCrm({kind:'registered',id:'u',status:'valid',orderPage:2,orderSort:'total',orderDesc:false,productPage:3,productSort:'units',productDesc:true});
 assert.deepEqual(call,['admin_customer_crm',{p_kind:'registered',p_id:'u',p_status:'valid',p_order_page:2,p_order_sort:'total',p_order_desc:false,p_product_page:3,p_product_sort:'units',p_product_desc:true}]);
});
test('errores de consulta no se convierten en historial vacío',async()=>{
 const input={kind:'commercial',search:'',activity:'all',sort:'name',descending:false,page:1};
 await assert.rejects(service({rpc:async()=>({error:{message:'No autorizado'}})}).getDirectoryPage(input),/No autorizado/);
 await assert.rejects(service({rpc:async()=>({data:null,error:null})}).getDirectoryPage(input),/No se pudo consultar/);
});
test('validación de altas y ediciones distingue las entidades',()=>{
 const {validateCustomerDraft:v}=service({});const draft={name:'José',phone:'3794123456',address:'',email:'a@example.com'};
 assert.equal(v('commercial',false,draft,''),null);assert.equal(v('registered',true,draft,'12345678'),null);
 assert.ok(v('commercial',false,{...draft,phone:''},''));assert.equal(v('registered',false,{...draft,phone:''},''),null);
 assert.ok(v('registered',true,{...draft,phone:'abc'},'12345678'));assert.ok(v('registered',true,{...draft,email:'invalid'},'12345678'));assert.ok(v('registered',true,draft,'short'));assert.ok(v('commercial',false,{...draft,name:' '},''));
});

/* eslint-disable @typescript-eslint/no-require-imports -- Node QA uses CommonJS. */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');

function services(error=null){
  const calls=[];
  const client={auth:{
    signOut:async options=>{calls.push(options);return {error};},
    signInWithPassword:async()=>({data:{user:{id:'customer',email:'customer@example.com'}},error:null}),
  },rpc:async()=>({data:{active:true,roles:[]},error:null})};
  const mocks={'@/lib/supabase/client':{getSupabaseBrowserClient:()=>client}};
  return {calls,customer:loadSource('src/features/clientes/services/customer-account.service.ts',mocks),admin:loadSource('src/features/auth/services/auth.service.ts',{...mocks,'@/lib/config/env':{requireSupabaseConfigured:()=>{}}})};
}
test('cerrar sesión de cliente revoca solo la sesión actual',async()=>{
  const {calls,customer}=services();
  await customer.signOutCustomer();
  assert.deepEqual(calls,[{scope:'local'}]);
});
test('cerrar sesión administrativa revoca solo la sesión actual',async()=>{
  const {calls,admin}=services();
  await admin.logoutAdmin();
  assert.deepEqual(calls,[{scope:'local'}]);
});
test('rechazar ingreso al panel no revoca las otras sesiones del usuario',async()=>{
  const {calls,admin}=services();
  await assert.rejects(admin.loginAdmin('customer@example.com','password'),/no tiene permisos/);
  assert.deepEqual(calls,[{scope:'local'}]);
});
test('se preserva el manejo de errores al cerrar sesión',async()=>{
  const {calls,customer,admin}=services({message:'Error de conexión'});
  await assert.rejects(customer.signOutCustomer(),/Error de conexión/);
  await assert.rejects(admin.logoutAdmin(),/Error de conexión/);
  assert.deepEqual(calls,[{scope:'local'},{scope:'local'}]);
});

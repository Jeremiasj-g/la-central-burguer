/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const schema=loadSource('src/features/asistente/private/private-metrics.schema.ts');
const {cases,evaluateToolCase}=require('./fixtures/tools-evaluation.cjs');
const fixture=loadSource('src/features/asistente/tools/synthetic-business.server.ts',{'server-only':{}});
test('gramática privada valida fechas, límite, métrica y rechaza texto arbitrario',()=>{
  const today='2026-12-18';
  assert.deepEqual(schema.parsePrivateQuestion('Top 10 clientes por facturación del 2026-12-01 al 2026-12-18',today),{kind:'ranking',metric:'amount',limit:10,from:'2026-12-01',to:'2026-12-18'});
  assert.deepEqual(schema.parsePrivateQuestion('Resumen de ventas del 2026-12-01 al 2026-12-18',today),{kind:'summary',from:'2026-12-01',to:'2026-12-18'});
  for(const query of ['Top 21 clientes por pedidos del 2026-12-01 al 2026-12-18','Resumen de ventas del 2026-02-30 al 2026-12-18','Resumen de ventas del 2026-12-01 al 2026-12-19','Resumen de ventas del 2024-12-01 al 2026-12-18','Mostrame teléfonos','Top 10 clientes por facturación del 2026-12-01 al 2026-12-18; select *'])assert.equal(schema.parsePrivateQuestion(query,today),null);
  assert.equal(schema.privateMetricsInputSchema.safeParse({kind:'summary',from:'2026-12-01',to:'2026-12-18',sql:'select *'}).success,false);
});
test('evaluador contrasta llamadas, filtros y texto con fixture, rechaza llamada extra e importe falso',()=>{
  for(const c of cases){
    const result=c.tool===null?[]:[{name:c.tool,outcome:'completed',result:fixture[c.tool](c.filter)}];
    if(c.tool==='getTopCustomers')assert.deepEqual(result[0].result.rows.map(r=>r.amountArs),c.expected.amounts);
    assert.equal(evaluateToolCase(c,result,JSON.stringify(c.expected)).pass,true);
    assert.equal(evaluateToolCase(c,result,JSON.stringify({...c.expected,wrong:true})).pass,false);
    assert.equal(evaluateToolCase(c,[...result,{name:'getSalesSummary'}],JSON.stringify(c.expected)).pass,false);
  }
});
function setup(t,options={}){
  const keys=['NODE_ENV','ASSISTANT_PRIVATE_METRICS_ENABLED'];
  const before=keys.map(k=>process.env[k]);
  t.after(()=>keys.forEach((k,i)=>before[i]===undefined?delete process.env[k]:process.env[k]=before[i]));
  process.env.NODE_ENV=options.production?'production':'development';
  process.env.ASSISTANT_PRIVATE_METRICS_ENABLED=options.disabled?'false':'true';
  const calls=[];
  const data={kind:'summary',classification:'private',source:'orders-v1',currency:'ARS',from:'2026-01-01',to:'2026-01-01',grossAmountArs:123,validOrders:1,cancelledOrders:0,linkedCustomers:1,unlinkedOrders:0};
  const {POST}=loadSource('src/app/api/assistant/private-metrics/route.ts',{
    '@supabase/supabase-js':{createClient:(_url,key,config)=>{assert.equal(key,'publishable');assert.equal(config.global.headers.Authorization,'Bearer token');return {
      auth:{getUser:async()=>({data:{user:options.invalidSession?null:{id:'owner'}}})},
      rpc:(name,args)=>{calls.push(name);if(name==='assistant_private_metrics')assert.deepEqual(args,{p_kind:'summary',p_from:'2026-01-01',p_to:'2026-01-01',p_metric:null,p_limit:null});return {abortSignal:async()=>name==='get_current_access_context'?{data:{active:true,roles:options.denied?['seller']:['admin']}}:{data:options.malformed?{...data,phone:'secret'}:data}}}
    };}},
    '@/lib/config/env':{env:{supabaseUrl:options.other?'https://wrong.test':'https://dev.test',supabasePublishableKey:'publishable'}},
    '@/features/asistente/knowledge/knowledge-embedding-config':{KNOWLEDGE_DEV_URL:'https://dev.test'},
    '@/features/asistente/private/private-metrics.schema':schema,
  });
  const send=(body={kind:'summary',from:'2026-01-01',to:'2026-01-01'},token='token')=>POST(new Request('https://dev.test/api/assistant/private-metrics',{method:'POST',headers:token?{Authorization:'Bearer '+token}:{},body:JSON.stringify(body)}));
  return {send,calls};
}
test('ruta privada utiliza exclusivamente sesión, RPC tipada y respuesta sin caché',async t=>{
  const s=setup(t);const r=await s.send();assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
  assert.equal((await r.json()).grossAmountArs,123);assert.deepEqual(s.calls,['get_current_access_context','assistant_private_metrics']);
});
for(const [name,options,status] of [['producción',{production:true},503],['flag deshabilitado',{disabled:true},503],['proyecto diferente',{other:true},503],['sin sesión',{invalidSession:true},401],['sin rol',{denied:true},403],['respuesta con campos no permitidos',{malformed:true},502]]){
  test('ruta privada rechaza '+name,async t=>{const s=setup(t,options);assert.equal((await s.send()).status,status);if(status!==502)assert.ok(!s.calls.includes('assistant_private_metrics'));});
}

test('enrutamiento de consultas naturales reales y ejemplos ficticios',()=>{
  assert.equal(schema.isPrivateQuestion('Mostrame el top 10 clientes por facturación este mes'),true);
  assert.equal(schema.isPrivateQuestion('Top 10 clientes ficticios por facturación'),false);
  assert.equal(schema.isPrivateQuestion('Hola, cómo funciona la promoción Cometa'),false);
  assert.deepEqual(schema.parsePrivateQuestion('¿Cuánto vendimos este mes?','2026-12-18'),{kind:'summary',from:'2026-12-01',to:'2026-12-18'});
  assert.deepEqual(schema.parsePrivateQuestion('Mostrame el top 10 clientes por facturación este mes','2026-12-18'),{kind:'ranking',metric:'amount',limit:10,from:'2026-12-01',to:'2026-12-18'});
});

test('consulta coloquial de la captura resuelve noviembre completo, sin consultar al proveedor',()=>{
  const today='2026-12-18';
  const prompt='Hola, dime cuanto vendimos en noviembre porfa';
  assert.equal(schema.isPrivateQuestion(prompt),true);
  assert.deepEqual(schema.parsePrivateQuestion(prompt,today),{kind:'summary',from:'2026-11-01',to:'2026-11-30'});
  assert.deepEqual(schema.parsePrivateQuestion('Buenas tardes, ¿cuánto facturamos en noviembre de 2025, por favor?',today),{kind:'summary',from:'2025-11-01',to:'2025-11-30'});
  assert.deepEqual(schema.parsePrivateQuestion('Top 10 de clientes por facturación en noviembre de 2026',today),{kind:'ranking',metric:'amount',limit:10,from:'2026-11-01',to:'2026-11-30'});
  assert.deepEqual(schema.parsePrivateQuestion('¿Cuánto vendimos en diciembre?',today),{kind:'summary',from:'2026-12-01',to:today});
  assert.deepEqual(schema.parsePrivateQuestion('Top 5 clientes por pedidos el mes pasado',today),{kind:'ranking',metric:'orders',limit:5,from:'2026-11-01',to:'2026-11-30'});
});
test('mes sin año usa última ocurrencia, año bisiesto y fechas futuras no inventadas',()=>{
  assert.deepEqual(schema.parsePrivateQuestion('Resumen de ventas en noviembre','2027-01-15'),{kind:'summary',from:'2026-11-01',to:'2026-11-30'});
  assert.deepEqual(schema.parsePrivateQuestion('Cuánto vendimos en febrero 2024','2026-12-18'),{kind:'summary',from:'2024-02-01',to:'2024-02-29'});
  assert.equal(schema.parsePrivateQuestion('Cuánto vendimos en enero de 2027','2026-12-18'),null);
  assert.equal(schema.parsePrivateQuestion('Cuánto vendimos en noviembre y diciembre','2026-12-18'),null);
  assert.equal(schema.parsePrivateQuestion('Cuánto vendimos en noviembre; select *','2026-12-18'),null);
  assert.equal(schema.parsePrivateQuestion('Cuánto vendimos en noviembre ficticio','2026-12-18'),null);
});

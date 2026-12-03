/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('./helpers/load-source.cjs');
const {explainStaffRate}=loadSource('src/features/personal/types/staff-payroll.types.ts');
const rate={id:'r',employee_id:null,weekday_rate:100,saturday_rate:125,sunday_rate:150};
const a={id:'a',employee_id:'e',work_date:'2026-12-06',attendance_kind:'present',approval_status:'approved',rate_id:'r',amount_snapshot:300,special_rate_id:'s'};
const context={rates:[rate],special_rates:[{id:'s',reason:'Feriado',mode:'multiplier',value:2}]};
test('explains recorded special and historic base, not a current tariff',()=>{
  assert.deepEqual(explainStaffRate(a,{...context,rates:[{...rate,id:'new',sunday_rate:999},rate]}),{reason:'Feriado',rule:'×2',base:150,adjustment:150});
});
test('fixed special can also explain a decrease',()=>{
  assert.deepEqual(explainStaffRate({...a,amount_snapshot:120},{...context,special_rates:[{id:'s',reason:'Excepción',mode:'fixed',value:120}]}),{reason:'Excepción',rule:'Importe fijo',base:150,adjustment:-30});
});
test('does not invent details when a referenced special is missing',()=>{
  assert.equal(explainStaffRate(a,{rates:[rate]}).rule,'Motivo no disponible');
});
test('does not infer a special by date and explains a distinct daily rate',()=>{
  assert.equal(explainStaffRate({...a,special_rate_id:null,amount_snapshot:150},context).reason,'Tarifa de domingo');
});
test('ordinary, absent and pending rows do not show an explanation',()=>{
  assert.equal(explainStaffRate({...a,special_rate_id:null,work_date:'2026-12-07',amount_snapshot:100},context),null);
  assert.equal(explainStaffRate({...a,attendance_kind:'absent'},context),null);
  assert.equal(explainStaffRate({...a,approval_status:'pending'},context),null);
});
test('inconsistent historical amount keeps reason but omits derived breakdown',()=>{
  assert.deepEqual(explainStaffRate(a,context,250),{reason:'Feriado',rule:'×2',base:null,adjustment:null});
});
test('uses the actual per-day value and percentage rule',()=>{
  assert.deepEqual(explainStaffRate({...a,amount_snapshot:300},{rates:[rate],rate_days:[{rate_id:'r',iso_day:7,amount:200}],special_rates:[{id:'s',reason:'Plus',mode:'percent',value:50}]}),{reason:'Plus',rule:'+50%',base:200,adjustment:100});
});

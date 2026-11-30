/* eslint-disable @typescript-eslint/no-require-imports */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('./helpers/load-source.cjs');
const {staffAmountLimit,resolveStaffAmount}=loadSource('src/features/personal/types/staff-payroll.types.ts');
test('completo y porcentaje de saldo disponible',()=>{
 assert.equal(resolveStaffAmount('full',47000),47000);
 assert.equal(resolveStaffAmount('percent',47000,undefined,50),23500);
 assert.equal(resolveStaffAmount('percent',100.01,undefined,50),50.01);
 assert.equal(resolveStaffAmount('percent',7000,undefined,101),undefined);
 assert.equal(resolveStaffAmount('manual',7000,7001),undefined);
 assert.equal(resolveStaffAmount('manual',7000,3500),3500);
 assert.equal(resolveStaffAmount('full',0),undefined);
});
test('el anticipo se limita al menor entre saldo y disponible',()=>{
 const dashboard={payrolls:[{id:'p'}],lines:[{payroll_id:'p',rate_amount_snapshot:47000}],payments:[{id:'a',payment_kind:'advance',amount:7000}],allocations:[]};
 assert.equal(staffAmountLimit('p',dashboard),47000);
 assert.equal(staffAmountLimit('p',dashboard,'a'),7000);
 assert.equal(staffAmountLimit('p',dashboard,'missing'),0);
 assert.equal(staffAmountLimit('missing',dashboard,'a'),0);
});

test('aplicar anticipo completo conserva excedente si supera el saldo',()=>{
 const dashboard={payrolls:[{id:'p'}],lines:[{payroll_id:'p',rate_amount_snapshot:5000}],payments:[{id:'a',payment_kind:'advance',amount:7000}],allocations:[]};
 const amount=resolveStaffAmount('full',staffAmountLimit('p',dashboard,'a'));
 assert.equal(amount,5000);
 assert.equal(7000-amount,2000);
 assert.equal(resolveStaffAmount('full',staffAmountLimit('p',dashboard,'missing')),undefined);
});
test('la aplicación de anticipos no ofrece modalidades de pago',()=>{
 const fs=require('node:fs');
 const modal=fs.readFileSync('src/features/personal/components/StaffEditorModal.tsx','utf8');
 const section=modal.split("{draft.type === 'apply' ? (")[1].split("{draft.type === 'reverse' ? (")[0];
 assert.doesNotMatch(section,/<AmountField|<NumericInput/);
 assert.match(section,/Importe a aplicar automáticamente/);
 assert.match(section,/Anticipo restante/);
});

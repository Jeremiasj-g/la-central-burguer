/* eslint-disable @typescript-eslint/no-require-imports */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('./helpers/load-source.cjs');
const {editMoneyInput,displayLocalizedNumber}=loadSource('src/shared/utils/localized-number.utils.ts');
test('money: escritura progresiva mantiene cursor antes de centavos',()=>{
 let state={text:'',caret:0};
 for(const digit of '50000'){
  const raw=state.text.slice(0,state.caret)+digit+state.text.slice(state.caret);
  state=editMoneyInput(state.text,raw,state.caret+1,'insertText');
 }
 assert.equal(state.text,'$50.000,00');
 assert.equal(state.value,50000);
 const decimal=editMoneyInput(state.text,state.text.slice(0,state.caret)+'.'+state.text.slice(state.caret),state.caret+1,'insertText');
 const cents=editMoneyInput(decimal.text,decimal.text.slice(0,decimal.caret)+'2'+decimal.text.slice(decimal.caret),decimal.caret+1,'insertText');
 assert.equal(cents.text,'$50.000,20');
 assert.equal(cents.value,50000.2);
});
test('money: pegado y vacío',()=>{
 for(const raw of ['50000.20','50.000,20','$50.000,20']){
  assert.equal(editMoneyInput('',raw,raw.length,'insertFromPaste').text,'$50.000,20');
 }
 assert.equal(editMoneyInput('$50.000,00','',0,'deleteContentBackward').value,undefined);
 assert.equal(displayLocalizedNumber(50000,'money',true,true),'$50.000,00');
 assert.equal(displayLocalizedNumber(.064,'decimal'),'0,064');
});

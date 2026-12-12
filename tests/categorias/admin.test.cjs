/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const {categoryDraft,validateCategoryDraft,matchesCategory,sortCategories}=loadSource('src/features/categorias/utils/category-admin.utils.ts');
const a={id:'a',name:'Clásicas',description:'Hamburguesas',order:2,active:true};
const b={id:'b',name:'Bebidas',description:'Gaseosas',order:10,active:false};
const c={id:'c',name:'Extras',order:1,active:true};
test('búsqueda por nombre y descripción sin tildes',()=>{assert.ok(matchesCategory(a,'CLASICAS'));assert.ok(matchesCategory(a,' hamburguesas '));assert.equal(matchesCategory(b,'clásicas'),false);});
test('ordenamiento numérico, estados y cantidades',()=>{assert.deepEqual(sortCategories([b,a,c],{key:'order',descending:false},null).map(v=>v.id),['c','a','b']);assert.deepEqual(sortCategories([b,a,c],{key:'products',descending:true},new Map([['a',4],['b',2]])).map(v=>v.id),['a','b','c']);assert.deepEqual(sortCategories([b,a,c],{key:'active',descending:false},null).map(v=>v.id),['b','c','a']);});
test('valida orden vacío, decimal, cero y límites; conserva borrador',()=>{const draft=categoryDraft(a);assert.equal(validateCategoryDraft(draft),null);for(const order of [undefined,0,-1,1.5,2147483648])assert.ok(validateCategoryDraft({...draft,order}));assert.ok(validateCategoryDraft({...draft,name:'  '}));assert.ok(validateCategoryDraft({...draft,name:'!!'}));assert.equal(validateCategoryDraft({...draft,name:'Papas',order:1}),null);assert.equal(draft.order,2);});

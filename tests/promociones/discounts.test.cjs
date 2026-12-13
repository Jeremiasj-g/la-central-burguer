/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');const assert=require('node:assert/strict');const {loadSource}=require('../personal/helpers/load-source.cjs');
const {validateCampaign,campaignStatus,discountForProduct,discountedPrice,businessDate,sortCampaigns,campaignFingerprint,normalizeCampaignText}=loadSource('src/features/promociones/utils/descuentos.utils.ts');
const c={id:'a',title:'Oferta clásica',category_ids:['cat'],product_ids:[],product_id:null,discount_percent:25,starts_on:'2026-12-12',ends_on:'2026-12-13',enabled:true};
test('valida porcentaje, fechas reales y alcance',()=>{assert.equal(validateCampaign(c),null);for(const n of [undefined,0,100,NaN,12.345])assert.ok(validateCampaign({...c,discount_percent:n}));assert.ok(validateCampaign({...c,ends_on:'2026-02-30'}));assert.ok(validateCampaign({...c,product_ids:['p']}));assert.ok(validateCampaign({...c,category_ids:[]}));assert.equal(validateCampaign({...c,discount_percent:99.99}),null);});
test('vigencia inclusiva, pausa y fecha local',()=>{assert.equal(campaignStatus(c,'2026-12-11'),'scheduled');assert.equal(campaignStatus(c,'2026-12-12'),'active');assert.equal(campaignStatus(c,'2026-12-13'),'active');assert.equal(campaignStatus(c,'2026-12-14'),'finished');assert.equal(campaignStatus({...c,enabled:false},'2026-12-12'),'paused');assert.equal(businessDate(new Date('2026-12-13T01:59:00Z')),'2026-12-12');});
test('solo mayor oferta, sin acumulación',()=>{const p={...c,id:'b',category_ids:[],product_ids:['p'],discount_percent:35};assert.equal(discountForProduct([c,p],'p','cat','2026-12-12'),35);assert.equal(discountForProduct([c,{...p,enabled:false}],'p','cat','2026-12-12'),25);assert.equal(discountedPrice(12500,35),8125);});
test('orden numérico, búsqueda y huella',()=>{assert.equal(normalizeCampaignText(' CLÁSICA  '),'clasica');assert.deepEqual(sortCampaigns([c,{...c,id:'b',discount_percent:9}],{key:'discount',descending:false},'2026-12-12',r=>r.title).map(r=>r.id),['b','a']);assert.equal(campaignFingerprint({...c,category_ids:['a','b']}),campaignFingerprint({...c,category_ids:['b','a']}));});

const {effectiveProductOffer,campaignPrice,campaignRisk}=loadSource('src/features/promociones/utils/descuentos.utils.ts');
test('precio fijo exacto, menor precio y vigencia',()=>{const fixed={...c,id:'f',mode:'fixed_price',category_ids:[],product_ids:['p'],discount_percent:null,fixed_price:10000.5};assert.equal(validateCampaign(fixed),null);assert.ok(validateCampaign({...fixed,category_ids:['cat'],product_ids:[]}));assert.equal(effectiveProductOffer([fixed],'p','cat',12500,'2026-12-12').price,10000.5);assert.equal(effectiveProductOffer([fixed,c],'p','cat',12500,'2026-12-12').price,9375);assert.equal(effectiveProductOffer([fixed],'p','cat',9000,'2026-12-12').price,9000);assert.equal(effectiveProductOffer([fixed],'p','cat',12500.25,'2026-12-14').price,12500.25);assert.equal(effectiveProductOffer([{...fixed,enabled:false}],'p','cat',12500,'2026-12-12').price,12500);});
test('advertencias no bloqueantes',()=>{assert.equal(campaignRisk(10000,10000).kind,'break_even');assert.equal(campaignRisk(10000,18348.73).kind,'loss');assert.equal(campaignRisk(10000,9069.365).kind,'low');assert.equal(campaignRisk(10000,null).kind,'unknown');assert.equal(campaignRisk(10000,5000).kind,'ok');assert.equal(campaignPrice(9000,{mode:'fixed_price',fixed_price:10000}),9000);});

const {campaignOverlapPrice}=loadSource('src/features/promociones/utils/descuentos.utils.ts');
test('campañas superpuestas solo dentro de la vigencia',()=>{const draft={...c,mode:'fixed_price',category_ids:[],product_ids:['p'],fixed_price:10000,discount_percent:null};const other={...c,id:'other',discount_percent:40,starts_on:'2026-12-13',ends_on:'2026-12-14'};assert.equal(campaignOverlapPrice([other],draft,'p','cat',12500),7500);assert.equal(campaignOverlapPrice([other],draft,'p','cat',12500,'other'),10000);assert.equal(campaignOverlapPrice([{...other,starts_on:'2026-12-14'}],draft,'p','cat',12500),10000);});

const {filterCampaignPickerProducts}=loadSource('src/features/promociones/utils/descuentos.utils.ts');
test('selector de campaña conserva el orden y los productos originales independientemente de las marcas',()=>{
 const catalog=[{id:'c',name:'Chicago Doble',active:true,categoryId:'burgers'},{id:'a',name:'Americana Doble',active:true,categoryId:'burgers'},{id:'b',name:'Bajonera Doble',active:false,categoryId:'burgers'},{id:'d',name:'Otra',active:false,categoryId:'other'}];
 const categories=new Map([['burgers','Hamburguesas'],['other','Otros']]);
 const original=['b'];
 const order=()=>filterCampaignPickerProducts(catalog,categories,'',original).map(p=>p.id);
 let checked=['b'];assert.deepEqual(order(),['a','b','c']);
 checked=[...checked,'c'];assert.deepEqual(order(),['a','b','c']);
 checked=checked.filter(id=>id!=='b');assert.deepEqual(checked,['c']);assert.deepEqual(order(),['a','b','c']);
 checked=[];assert.deepEqual(order(),['a','b','c']);
 assert.deepEqual(filterCampaignPickerProducts(catalog,categories,'chicago',original).map(p=>p.id),['c']);
 assert.deepEqual(filterCampaignPickerProducts(catalog,categories,'hamburguesas',[]).map(p=>p.id),['a','c']);
 assert.deepEqual(catalog.map(p=>p.id),['c','a','b','d']);
});

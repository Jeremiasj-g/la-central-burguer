const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const dates=loadSource('src/features/reportes/utils/report-dates.utils.ts');
const utils=loadSource('src/features/reportes/utils/reportes.utils.ts',{'./report-dates.utils':dates});
const charts=loadSource('src/features/reportes/utils/report-charts.utils.ts',{'./report-dates.utils':dates,'./reportes.utils':utils});
const finance=loadSource('src/features/pedidosya/utils/pedidosya-finance.utils.ts');
const {combineFinance}=finance;
const external=combineFinance([{total:8,delivered:7,cancelled:1,gross_count:7,gross:151400,platform_count:8,platform_income:60654.77}],'2026-12-01',[{day:'2026-12-04',delivered:7,cancelled:1,gross:151400,income:61069.20}]);
const dataset={orders:[{id:'w',source:'web',status:'entregado',total:162000,deliveryCost:0,deliveryMethod:'delivery',paymentPreference:'efectivo',createdAt:'2026-12-04T15:00:00Z'}],items:[{orderId:'w',quantity:2,productId:'a',productName:'A',total:162000}],settledDeliveryCommissions:[],pedidosYaFinance:external};
test('origen distingue bruto, neto, pedidos válidos, cancelados y unidades desconocidas',()=>{
 const rows=utils.groupReport(dataset,'source');
 const py=rows.find(r=>r.key==='pedidosya');
 assert.equal(py.revenue,151400);assert.equal(py.netRevenue,60654.77);assert.equal(py.orders,7);assert.equal(py.cancelledOrders,1);assert.equal(py.units,null);
 assert.equal(py.share,151400/313400);
 assert.equal(rows.find(r=>r.key==='web').netRevenue,162000);
 assert.deepEqual(utils.getNetSourceSegments(dataset).map(s=>s.amount),[162000,60654.77]);
});
test('filtrado solo PedidosYa no requiere pedidos internos, conserva ingresos',()=>{
 const d={...dataset,orders:[],items:[]};
 assert.equal(utils.groupReport(d,'source')[0].netRevenue,60654.77);
 assert.equal(utils.groupReport(d,'source')[0].share,1);
 assert.equal(utils.groupReport(d,'day')[0].revenue,151400);
 assert.equal(utils.groupReport(d,'product').length,0);
});
test('consolidación en fechas y canales no inventa unidades ni duplica pedidos',()=>{
 for(const group of ['day','week','month']){
  const rows=utils.groupReport(dataset,group);assert.equal(rows.length,1);assert.equal(rows[0].revenue,313400);assert.equal(rows[0].orders,8);assert.equal(rows[0].units,null);
 }
 for(const group of ['payment','delivery']){
  const [row,...rest]=utils.groupReport(dataset,group);
  assert.equal(rest.length,0);assert.equal(row.orders,1);assert.equal(row.revenue,162000);assert.equal(row.share,1);
  assert.ok(row.key!=='pedidosya');
 }
 assert.equal(utils.groupReport(dataset,'product')[0].units,2);
});
test('bruto o neto faltante no se contabilizan como cero',()=>{
 const d={...dataset,pedidosYaFinance:{...external,gross:null,net:null}};
 const rows=utils.groupReport(d,'source');
 assert.equal(rows.find(r=>r.key==='pedidosya').revenue,null);
 assert.ok(rows.every(r=>r.share===null));assert.deepEqual(utils.getNetSourceSegments(d),[]);
});
test('gráficas suman facturación externa pero no clasifican PedidosYa como pago o entrega',()=>{
 const result=charts.buildReportChartData(dataset,{allTime:true});
 assert.equal(result.revenueByDay.reduce((s,r)=>s+r.revenue,0),313400);
 assert.deepEqual(result.paymentMethods,[{name:'Efectivo',value:1}]);
 assert.deepEqual(result.deliveryMethods,[{name:'Delivery',value:100,orders:1}]);
 assert.equal(result.topProducts[0].value,2);
});
test('desglose neto resta comisiones por origen y conserva mostrador separado',()=>{
 const d={...dataset,orders:[...dataset.orders,{...dataset.orders[0],id:'a',source:'admin',total:2000}],settledDeliveryCommissions:[{orderId:'w',amount:500}]};
 const segments=utils.getNetSourceSegments(d);
 assert.deepEqual(segments.map(s=>[s.key,s.amount]),[['web',161500],['admin',2000],['pedidosya',60654.77]]);
});

test('con origen PedidosYa únicamente no se muestran pagos ni entregas internas',()=>{
 const d={...dataset,orders:[],items:[]};
 assert.deepEqual(utils.groupReport(d,'payment'),[]);
 assert.deepEqual(utils.groupReport(d,'delivery'),[]);
 const result=charts.buildReportChartData(d,{allTime:true});
 assert.deepEqual(result.paymentMethods,[]);
 assert.deepEqual(result.deliveryMethods,[]);
 assert.equal(result.revenueByDay.reduce((s,r)=>s+r.revenue,0),151400);
 assert.equal(finance.combinedFinancialNet(162000,external.net),222654.77);
});
test('un registro manual antiguo no entra en pago o entrega y no se infiere efectivo',()=>{
 const d={...dataset,orders:[...dataset.orders,{...dataset.orders[0],id:'legacy',source:'pedidosya',paymentPreference:'pedidosya',total:5000}]};
 for(const group of ['payment','delivery'])assert.equal(utils.groupReport(d,group)[0].revenue,162000);
 const result=charts.buildReportChartData(d,{allTime:true});
 assert.deepEqual(result.paymentMethods,[{name:'Efectivo',value:1}]);
 assert.deepEqual(result.deliveryMethods,[{name:'Delivery',value:100,orders:1}]);
 assert.equal(utils.reportPaymentLabel('pedidosya'),'Sin dato');
});
test('filtros explícitos de pago y entrega excluyen los registros externos; origen PedidosYa mantiene el neto',async()=>{
 let calls=0;
 const selection={select(){return this},order(){return this},limit(){return this},async maybeSingle(){return {data:{ordered_on:'2026-12-01'},error:null}}};
 const service=loadSource('src/features/pedidosya/services/pedidosya.service.ts',{
  '../utils/pedidosya-finance.utils':finance,
  '@/lib/supabase/client':{getSupabaseBrowserClient:()=>({from(){return selection},async rpc(){calls++;return {data:{stats:{total:8,delivered:7,cancelled:1,gross_count:7,gross:151400,platform_count:8,platform_income:60654.77},daily:[]},error:null}}})},
 });
 const base={source:'all',paymentMethod:'all',deliveryMethod:'all',status:'valid',from:'2026-12-01',to:'2026-12-23',allTime:false,search:''};
 for(const patch of [{paymentMethod:'efectivo'},{paymentMethod:'transferencia'},{paymentMethod:'combinado'},{deliveryMethod:'delivery'},{deliveryMethod:'retiro_local'},{source:'web'}]){
  const excluded=await service.getPedidosYaFinance({...base,...patch});assert.equal(excluded.orders,0);assert.equal(excluded.net,0);
 }
 assert.equal(calls,0);
 assert.equal((await service.getPedidosYaFinance({...base,source:'pedidosya'})).net,60654.77);
 assert.equal((await service.getPedidosYaFinance(base)).net,60654.77);
 assert.equal(calls,2);
});

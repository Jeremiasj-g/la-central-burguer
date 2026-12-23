const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const dates=loadSource('src/features/reportes/utils/report-dates.utils.ts');
const utils=loadSource('src/features/reportes/utils/reportes.utils.ts',{'./report-dates.utils':dates});
const charts=loadSource('src/features/reportes/utils/report-charts.utils.ts',{'./report-dates.utils':dates,'./reportes.utils':utils});
const {combineFinance}=loadSource('src/features/pedidosya/utils/pedidosya-finance.utils.ts');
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
 for(const group of ['payment','delivery'])assert.equal(utils.groupReport(dataset,group).find(r=>r.key==='pedidosya').orders,7);
 assert.equal(utils.groupReport(dataset,'product')[0].units,2);
});
test('bruto o neto faltante no se contabilizan como cero',()=>{
 const d={...dataset,pedidosYaFinance:{...external,gross:null,net:null}};
 const rows=utils.groupReport(d,'source');
 assert.equal(rows.find(r=>r.key==='pedidosya').revenue,null);
 assert.ok(rows.every(r=>r.share===null));assert.deepEqual(utils.getNetSourceSegments(d),[]);
});
test('gráficas suman facturación externa completa y pedidos por canal, no productos',()=>{
 const result=charts.buildReportChartData(dataset,{allTime:true});
 assert.equal(result.revenueByDay.reduce((s,r)=>s+r.revenue,0),313400);
 assert.equal(result.paymentMethods.find(r=>r.name==='PedidosYa').value,7);
 assert.equal(result.deliveryMethods.find(r=>r.name==='PedidosYa').orders,7);
 assert.equal(result.topProducts[0].value,2);
});
test('desglose neto resta comisiones por origen y conserva mostrador separado',()=>{
 const d={...dataset,orders:[...dataset.orders,{...dataset.orders[0],id:'a',source:'admin',total:2000}],settledDeliveryCommissions:[{orderId:'w',amount:500}]};
 const segments=utils.getNetSourceSegments(d);
 assert.deepEqual(segments.map(s=>[s.key,s.amount]),[['web',161500],['admin',2000],['pedidosya',60654.77]]);
});

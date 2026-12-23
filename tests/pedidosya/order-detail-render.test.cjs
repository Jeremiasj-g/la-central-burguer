/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createElement}=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const format=loadSource('src/shared/utils/format.utils.ts');
const animated=loadSource('src/shared/components/ui/AnimatedValue.tsx');
const distribution=loadSource('src/shared/components/ui/FinancialDistributionBar.tsx',{'./FinancialDistributionBar.module.css':{netDistributionFill:'netDistributionFill'}});
const {PedidosYaOrderDetail}=loadSource('src/features/pedidosya/components/PedidosYaOrderDetail.tsx',{
 '@/shared/utils/format.utils':format,
 '@/shared/components/ui/AnimatedValue':animated,
 '@/shared/components/ui/FinancialDistributionBar':distribution,
 '@/shared/components/ui/Button':{Button:({children,onClick,disabled,type})=>createElement('button',{onClick,disabled,type},children)},
 '../services/pedidosya.service':{getRevisions:async()=>[]},
 '../utils/pedidosya-finance.utils':loadSource('src/features/pedidosya/utils/pedidosya-finance.utils.ts'),
});
const order={id:'1',external_id:'2396354631',store:'Central',ordered_on:'2026-12-02',status:'delivered',status_label:'Entregado',raw_description:'1 Lomito especial',gross:23400,estimated_net:7881.91,reported_net:7881.91,store_discount:8644.38,advertising:4450,taxes:1434.96,commission:585,online_fee:403.75,operational_fee:0,other_fee:0,payout:7881.91,cash:0,debt:0,preparation_minutes:15,delivery_minutes:35,pickup_delivery_minutes:7,platform_details:{payment_method:'Pago online',delivery_type:'Delivery de PedidosYa',ordered_at:'2026-12-02 21:19:00',accepted_at:'2026-12-02T21:20:00',ready_at:'2026-12-02 21:35:00',picked_at:'2026-12-02 21:47:00',delivered_at:'2026-12-02 21:54:00',cancelled_at:null,rejection_owner:null,claim:'No',claim_reason:null}};
const render=(overrides={})=>renderToStaticMarkup(createElement(PedidosYaOrderDetail,{order:{...order,...overrides},onClose:()=>{}}));
test('agrupa el detalle sin cambiar los importes y conserva la barra oficial',()=>{
 const html=render();
 for(const section of ['Balance del pedido','Detalle de deducciones','Cobros y modalidad','Tiempos y seguimiento','Incidencias','Historial de cambios'])assert.ok(html.includes('aria-label="'+section+'"'),section);
 for(const value of ['$23.400','$8.644,38','$4.450','$1.434,96','$585','$403,75','$7.881,91','$15.518,09','1 Lomito especial','15 min','35 min','7 min'])assert.ok(html.includes(value),value);
 assert.ok(html.includes('Ingreso neto: $7.881,91 (33,7%); Deducciones y ajustes: $15.518,09 (66,3%)'));
 assert.ok(html.includes('02/12/2026 · 21:20:00'));
 assert.ok(html.includes('02/12/2026 · 21:54:00'));
 assert.ok(html.includes('Pago online'));
});
test('un pedido cancelado conserva motivo y neto negativo sin mostrar proporciones de facturación',()=>{
 const html=render({status:'cancelled',status_label:'Cancelado',estimated_net:-414.43,cancellation_reason:'Cancelación del pedido',platform_details:{...order.platform_details,cancelled_at:'2026-12-02 21:25:00'}});
 assert.ok(html.includes('Cancelación del pedido'));
 assert.ok(html.includes('02/12/2026 · 21:25:00'));
 assert.ok(html.includes('$-414,43'));
 assert.ok(!html.includes('role="img"'));
});
test('datos ausentes o neto fuera de rango no se convierten en cero ni inventan porcentaje',()=>{
 const html=render({gross:null,estimated_net:null,reported_net:null,payout:null,platform_details:null,raw_description:null,preparation_minutes:null});
 assert.ok(html.includes('Sin artículos informados.'));
 assert.ok(html.includes('—'));
 assert.ok(!html.includes('role="img"'));
 assert.ok(!html.includes('Cronología del pedido'));
 assert.ok(!render({estimated_net:24000}).includes('role="img"'));
});

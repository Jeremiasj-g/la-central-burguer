/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createElement}=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {loadSource}=require('../personal/helpers/load-source.cjs');
const finance=loadSource('src/features/pedidosya/utils/pedidosya-finance.utils.ts');
const format=loadSource('src/shared/utils/format.utils.ts');
const animated=loadSource('src/shared/components/ui/AnimatedValue.tsx');
const {PedidosYaMetrics,PedidosYaBalanceSkeleton}=loadSource('src/features/pedidosya/components/PedidosYaMetrics.tsx',{
 '@/shared/utils/format.utils':format,
 '@/shared/components/ui/AnimatedValue':animated,
 '../utils/pedidosya-finance.utils':finance,
});
const stats={total:8,delivered:7,cancelled:1,gross_count:7,gross:151400,net_count:7,estimated_net:61069.20,platform_count:8,platform_income:60654.77,store_discount:null,advertising:null,taxes:null,commission:null,online_fee:null,operational_fee:null,other_fee:null,payout:null};
const render=(data=stats,tab='Resumen')=>renderToStaticMarkup(createElement(PedidosYaMetrics,{stats:data,tab}));
test('el balance conserva los importes oficiales y sus ajustes',()=>{
 const html=render();
 assert.match(html,/aria-label="Balance comercial de PedidosYa"/);
 for(const amount of ['$151.400','$90.330,80','$61.069,20','$-414,43'])assert.ok(html.includes(amount),amount);
 assert.ok(html.includes('aria-label="$60.654,77"'));
 assert.ok(html.includes('bg-[#191b20]'));
});
test('el balance incompleto muestra advertencia y no inventa el neto',()=>{
 const html=render({...stats,platform_count:7,platform_income:61069.20});
 assert.match(html,/Falta el ingreso informado de 1 pedidos/);
 assert.ok(!html.includes('aria-label="$61.069,20"'));
 assert.ok(html.includes('—'));
});
test('el balance vacío y el estado de carga no muestran importes inventados',()=>{
 const html=render({...stats,total:0,delivered:0,cancelled:0,gross_count:0,net_count:0,platform_count:0,gross:null,estimated_net:null,platform_income:null});
 assert.ok(html.includes('aria-label="$0"'));
 assert.ok(!html.includes('Falta el ingreso informado'));
 const skeleton=renderToStaticMarkup(createElement(PedidosYaBalanceSkeleton));
 assert.ok(skeleton.includes('aria-hidden="true"'));
 assert.ok(skeleton.includes('bg-[#191b20]'));
});
test('operaciones mantiene sus indicadores sin incluir el balance',()=>{
 const html=render(stats,'Operaciones');
 assert.ok(html.includes('Preparación promedio'));
 assert.ok(!html.includes('Balance comercial de PedidosYa'));
});

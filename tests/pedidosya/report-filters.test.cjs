/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createElement}=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {loadSource}=require('../personal/helpers/load-source.cjs');

test('PedidosYa solo se ofrece como origen y restablece filtros internos incompatibles',()=>{
 const controls=new Map();
 const empty=()=>null;
 const {ReportFilters}=loadSource('src/features/reportes/components/ReportFilters.tsx',{
  '@/shared/components/ui/Select':{Select:props=>{controls.set(props['aria-label'],props);return null}},
  '@/shared/components/ui/Button':{Button:empty},
  '@/shared/components/ui/DatePickerField':{DatePickerField:empty},
  '@/shared/components/ui/Input':{Input:empty},
 });
 const initial={from:'2026-12-01',to:'2026-12-23',status:'valid',search:'123',source:'all',paymentMethod:'efectivo',deliveryMethod:'delivery',allTime:false};
 let next;
 const props={preset:'thisMonth',isLoading:false,onPresetChange:empty,onApply:empty,onReset:empty,onChange:value=>{next=value}};
 renderToStaticMarkup(createElement(ReportFilters,{...props,filters:initial}));
 const payment=controls.get('Método de pago interno');
 const delivery=controls.get('Tipo de entrega interna');
 const source=controls.get('Origen de la venta');
 assert.ok(!payment.options.some(option=>option.value==='pedidosya'));
 assert.ok(!delivery.options.some(option=>option.value==='pedidosya'));
 assert.ok(source.options.some(option=>option.value==='pedidosya'));
 source.onValueChange('pedidosya');
 assert.deepEqual(next,{...initial,source:'pedidosya',paymentMethod:'all',deliveryMethod:'all'});
 renderToStaticMarkup(createElement(ReportFilters,{...props,filters:next}));
 assert.equal(controls.get('Método de pago interno').disabled,true);
 assert.equal(controls.get('Tipo de entrega interna').disabled,true);
 controls.get('Origen de la venta').onValueChange('web');
 renderToStaticMarkup(createElement(ReportFilters,{...props,filters:next}));
 assert.equal(controls.get('Método de pago interno').disabled,false);
 assert.equal(controls.get('Tipo de entrega interna').disabled,false);
});

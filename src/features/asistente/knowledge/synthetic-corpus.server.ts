import 'server-only';
import type { SyntheticKnowledgeFragment } from './knowledge.types';

/**
 * Corpus de evaluación inventado, no derivado de bases ni reglas comerciales.
 * Una revisión del código debe acompañar cualquier alta de contenido.
 * No importar documentos, archivos Markdown del repo ni datos de Supabase aquí.
 */
export const syntheticCorpus = [
  {
    id: 'demo-catalogo-01', module: 'catalogo', title: 'Catálogo ficticio Aurora',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Catálogo',
    keywords: ['catalogo', 'producto', 'productos', 'categoria', 'categorias', 'aurora', 'artículos de prueba', 'mercadería', 'mercaderías'],
    content: 'En el negocio imaginario Aurora, los productos de prueba se agrupan en categorías. El producto ficticio Neblina pertenece a la categoría Ejemplos. Este catálogo no corresponde al de La Central Burger.',
  },
  {
    id: 'demo-recetas-01', module: 'recetas', title: 'Receta ficticia Neblina',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Recetas',
    keywords: ['receta', 'recetas', 'ingrediente', 'ingredientes', 'costo', 'costos', 'rendimiento', 'neblina', 'insumo', 'insumos', 'elaboración', 'preparación ficticia'],
    content: 'En una receta de ensayo, Neblina utiliza dos unidades del ingrediente Alfa y una del ingrediente Beta. Sus costos unitarios inventados son 30 y 40 créditos; el costo del ejemplo resulta 100 créditos. No es una receta ni un costo comercial real.',
  },
  {
    id: 'demo-promociones-01', module: 'promociones', title: 'Promoción ficticia Cometa',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Promociones',
    keywords: ['promocion', 'promociones', 'descuento', 'descuentos', 'campaña', 'campañas', 'cometa', 'rebaja', 'rebajas', 'oferta ficticia', 'oferta de prueba'],
    content: 'En el ejercicio Cometa, una promoción ficticia descuenta 10% sobre 200 créditos de prueba, dando 180 créditos. Es una regla inventada para evaluar respuestas, no una condición comercial vigente.',
  },
  {
    id: 'demo-pedidos-01', module: 'pedidos', title: 'Flujo ficticio de pedidos Lumen',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Pedidos',
    keywords: ['pedido', 'pedidos', 'estado del pedido', 'estados del pedido', 'entrega', 'lumen', 'compra simulada', 'no entregado', 'pedido preparado'],
    content: 'En el simulador Lumen, un pedido ficticio pasa por los estados recibido, preparado y entregado. El estado preparado no representa una entrega. Estos estados son exclusivamente un escenario de ensayo.',
  },
  {
    id: 'demo-cobros-01', module: 'cobros', title: 'Cobro ficticio Eclipse',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Cobros',
    keywords: ['cobro', 'cobros', 'pago', 'pagos', 'saldo pendiente', 'saldo de prueba', 'eclipse', 'abonar', 'abonarse', 'abono pendiente'],
    content: 'En el ejercicio Eclipse, se registra un pago de 70 créditos sobre un total ficticio de 100; el saldo del ejercicio es 30 créditos. No representa cobros, ventas ni medios de pago reales.',
  },
  {
    id: 'demo-reportes-01', module: 'reportes', title: 'Reporte ficticio Horizonte',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Reportes',
    keywords: ['reporte', 'reportes', 'informe', 'informes', 'margen', 'rentabilidad', 'horizonte', 'ingresos y gastos', 'porcentaje de ganancia', 'margen de ganancia'],
    content: 'En el informe ficticio Horizonte, los ingresos de ensayo son 500 créditos y el costo de ensayo 350 créditos. La diferencia del ejemplo es 150 créditos y el margen sobre ingresos es 30%. No contiene resultados reales del negocio.',
  },
] as const satisfies readonly SyntheticKnowledgeFragment[];

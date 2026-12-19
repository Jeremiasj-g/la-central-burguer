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
  {
    id: 'demo-catalogo-02', module: 'catalogo', title: 'Archivo ficticio Ámbar',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Archivo Ámbar',
    keywords: ['ámbar','precio archivado','importe histórico','etiqueta nueva','comprobante antiguo'],
    content: 'En la tienda inventada Ámbar, una ficha antigua conserva la etiqueta de 80 créditos y una ficha nueva indica 95. El comprobante antiguo sigue mostrando 80 créditos. No es una regla ni un registro de La Central Burger.',
  },
  {
    id: 'demo-recetas-02', module: 'recetas', title: 'Medidas ficticias Prisma',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Medidas Prisma',
    keywords: ['prisma','conversión de unidades','gramos a kilogramos','medio kilogramo','peso de mezcla'],
    content: 'En el laboratorio de cocina ficticio Prisma, una mezcla utiliza 500 gramos de polvo violeta. Un kilogramo de ese polvo vale 48 créditos imaginarios; 500 gramos son 0,5 kg y representan 24 créditos. Es un ejercicio de unidades, no un insumo real.',
  },
  {
    id: 'demo-recetas-03', module: 'recetas', title: 'Composición ficticia Mosaico',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Composición Mosaico',
    keywords: ['mosaico','composición anidada','piezas compuestas','mezcla incompleta','valor desconocido'],
    content: 'En el juego de cocina Mosaico, un plato imaginario usa dos piezas de 35 créditos cada una y una cobertura de 12. Con todas las piezas valuadas, suma 82 créditos. Si falta el valor de una pieza, el resultado se informa incompleto; no se supone cero. Reglas de este juego ficticio.',
  },
  {
    id: 'demo-promociones-02', module: 'promociones', title: 'Cupones ficticios Órbita',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Cupones Órbita',
    keywords: ['órbita','cupones simultáneos','cupón doble','beneficios superpuestos','elegir cupón'],
    content: 'En el mercado imaginario Órbita, un artículo vale 240 créditos. Hay dos cupones: uno resta 30 créditos y otro resta 50. El juego permite usar uno solo: el más conveniente deja 190 créditos. No describe ninguna oferta del comercio real.',
  },
  {
    id: 'demo-pedidos-02', module: 'pedidos', title: 'Cesta ficticia Brisa',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Cesta Brisa',
    keywords: ['brisa','cesta sin confirmar','borrador de compra','confirmar cesta','reserva provisional'],
    content: 'En el simulador Brisa, completar una cesta de 90 créditos crea solamente un borrador. Al pulsar confirmar y recibir el comprobante de ensayo se registra la operación. Una cesta abandonada no aporta importe al recuento de operaciones simuladas.',
  },
  {
    id: 'demo-cobros-02', module: 'cobros', title: 'Movimientos ficticios Faro',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Movimientos Faro',
    keywords: ['faro','distribución prevista','dinero recibido','movimiento confirmado','reintegro simulado'],
    content: 'En la caja de juguete Faro, el compromiso es de 160 créditos. Se prevén dos entregas de 100 y 60, pero sólo se reciben 100. Quedan 60 por recibir. Después se devuelven 20 de los 100: el neto recibido es 80 y restan 80. Son movimientos inventados.',
  },
  {
    id: 'demo-reportes-02', module: 'reportes', title: 'Cobertura ficticia Atlas',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Cobertura Atlas',
    keywords: ['atlas','cobertura parcial','importe cubierto','valor faltante','utilidad conocida'],
    content: 'En el tablero imaginario Atlas, una pieza aporta 120 créditos con gasto conocido de 75; otra aporta 80 con gasto desconocido. El ingreso total es 200 y el resultado conocido, sólo de la primera pieza, es 45 (37,5% de 120). No se puede determinar el resultado de ambas piezas.',
  },
  {
    id: 'demo-reportes-03', module: 'reportes', title: 'Recuento ficticio Delta',
    version: 1, classification: 'synthetic', source: 'Guía de ensayo: Recuento Delta',
    keywords: ['delta','recuento por canal','operaciones anuladas','envío separado','importe de líneas'],
    content: 'En el mercado ficticio Delta hay una operación de 110 créditos en artículos y 10 de envío, otra de 70 sin envío y una anulada de 200. Para el ejercicio se excluye la anulada: se cuentan dos operaciones, 190 créditos totales y 180 en artículos. No son ventas reales.',
  },
] as const satisfies readonly SyntheticKnowledgeFragment[];

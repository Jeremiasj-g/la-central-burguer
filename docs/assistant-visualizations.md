# Central Assistant — Fase 6.1: contratos de respuestas estructuradas

Estado: base de transporte implementada en DEV para el agente gratuito; sin renderizadores ni persistencia de visualizaciones todavía. No habilita datos comerciales reales.

## Decisión

Separar la narrativa del modelo de los valores verificados. Gemini conserva su elección dinámica de herramientas tipadas. El servidor transforma exclusivamente los resultados de herramientas exitosas del fixture synthetic-business-v2 en partes tipadas. El modelo no genera ni aprueba el esquema, valores, HTML, JavaScript, URLs o configuración de gráficos. El resultado no se agrega al prompt ni a la auditoría de invocaciones. Las cuatro partes no sustituyen la evidencia textual ni cambian los cálculos.

| Parte v1 | Herramienta | Contenido y criterio |
| --- | --- | --- |
| sales-summary | getSalesSummary | Importe bruto con envío, pedidos no cancelados/cancelados, clientes vinculados y no vinculados. Base para KPI. |
| customer-ranking | getTopCustomers | Filas ordenadas por métrica de consulta, total de clientes, límite y fecha. Base para tabla y barras. |
| order-groups | analyzeOrders | Agrupación, filtros, orden, total de grupos, ventas brutas y pedidos/cancelados. Base para series temporales o barras, según agrupación. |
| product-sales | analyzeProductSales | Agrupación histórica de producto/categoría, unidades, facturación de líneas sin envío, margen bruto nullable y cobertura de costos. |

Cada bloque lleva origen ficticio, período ISO inclusivo, moneda ARS e índice de invocación (1–6); los agrupados conservan filtros, límite y criterio. Los límites y el total de filas permiten distinguir dato parcial de resultado completo. Un margen desconocido es null, nunca cero; los márgenes negativos se conservan. No derivar totales globales de páginas parciales. Una consulta de catálogo/recetas conserva respuesta textual en este bloque.

## Transporte y seguridad

- `visualization.schema.ts`: Zod discriminado y estricto, fechas reales, límites (6 bloques, 20 filas ranking/50 agrupados, 64 KiB por envelope), números finitos, coherencia de totales/filas y margen, sin campos ajenos. Contrato versionado con identificadores de invocación únicos y ordenados.
- `visualization.server.ts`: adapta datos validados de operación exitosa; si el resultado no coincide con período/origen o no es representable, omite esa parte sin sustituir la respuesta original.
- Reutiliza la autorización y cancelación existentes. Sólo createSyntheticBusinessTools recolecta partes; el modo privado/real/general no las publica. No se crea herramienta adicional ni se consume cuota extra.
- En el SSE existente, después de guardado confirmado y antes de finishReason, se envía un evento `{"visualizations":{"version":1,"parts":[...]}}` únicamente en un turno completado que contiene bloques válidos. Si falla el guardado o la generación, no se emite. El cliente valida el envelope y devuelve las partes al consumidor del servicio; las versiones desconocidas o duplicadas se descartan sin alterar texto.
- El protocolo existente se conserva: no se migró a useChat ni a createUIMessageStream en este lote. Referencia del patrón de datos separados del texto: [Vercel AI SDK — Streaming Custom Data](https://ai-sdk.dev/docs/ai-sdk-ui/streaming-data). La persistencia sigue guardando el texto/diagnósticos/evidencia de fase 5; la persistencia versionada de partes y reconstrucción al recargar se hará en 6.6.
- No hay dependencias nuevas, flags, migraciones, modificaciones de datos ni despliegues.

## QA

`npm run test:asistente` verifica orígenes, permisos, período y límites, resultado de fixture, margen nulo/negativo, orden, duplicidad, eventos SSE, fallos de persistencia/generación y compatibilidad del cliente. En DEV, con agente ficticio habilitado, preguntar por ventas de noviembre 2026: texto esperado 28.500 ARS; en herramientas de desarrollador > Network > POST /api/assistant/chat > Response puede inspeccionarse el evento sales-summary (grossAmountArs 28500). No se verá una card todavía. Preguntar por ingredientes no produce bloques. No utilizar datos reales. 

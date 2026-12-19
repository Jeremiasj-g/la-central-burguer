# Central Assistant — Fases 6.1–6.5: respuestas estructuradas y gráficos

Estado: transporte, renderizadores, tablas, KPI y exportación implementados para el agente gratuito; sin persistencia de visualizaciones todavía. No habilita datos comerciales reales.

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

`npm run test:asistente` verifica orígenes, permisos, período y límites, resultado de fixture, margen nulo/negativo, orden, duplicidad, eventos SSE, fallos de persistencia/generación y compatibilidad del cliente. En DEV, con agente ficticio habilitado, preguntar por ventas de noviembre 2026: texto esperado 28.500 ARS; en herramientas de desarrollador > Network > POST /api/assistant/chat > Response puede inspeccionarse el evento sales-summary (grossAmountArs 28500). Desde 6.2–6.3 se muestran tarjetas de resumen. Preguntar por ingredientes no produce bloques. No utilizar datos reales. 


## 6.2–6.3 — registro de renderizadores y gráficos

- `AssistantVisualizations` usa un registro cerrado de componentes para resumen, barras y líneas. `visualization-view.ts` proyecta los datos sin consultar al modelo ni recalcular importes. Las tarjetas son un resumen inicial; tablas interactivas y KPI avanzados corresponden al siguiente bloque.
- Recharts (dependencia existente) se carga bajo demanda, con un contenedor de altura explícita y ancho adaptable. Los gráficos no tienen animación; incluyen tooltip, capa de accesibilidad y un detalle desplegable con todos los valores recibidos. Si el gráfico falla, se conserva el detalle y la narrativa.
- El ranking usa la métrica seleccionada (importe o pedidos); los agrupados no temporales y las ventas por producto/categoría usan barras. Una serie temporal de días/meses completa, con fechas válidas y al menos dos puntos, usa líneas en escala temporal UTC; no se inventan períodos faltantes. Una agrupación parcial o no representable como serie usa barras.
- Las barras muestran hasta 12 filas en el orden recibido; el detalle conserva todas. Las series completas muestran hasta 50 puntos. Se informa si los datos están limitados o si hay valores desconocidos; un margen nulo no se grafica como cero y los valores negativos conservan su signo.
- El historial de la sesión asocia cada envelope al ID del mensaje real confirmado, conversación, pregunta y respuesta. Sólo el turno ficticio confirmado puede recibir gráficos; al editar o reconciliar un turno se eliminan los bloques obsoletos. Se guardan hasta 20 asociaciones en memoria, sin localStorage ni migraciones. Al cambiar de conversación, recargar o reabrir historial se pierde la visualización (el texto sigue persistido); su reconstrucción está reservada a 6.6.
- Sin nuevas dependencias, llamadas a Gemini, cambios de permisos ni migraciones.

### Pruebas manuales (modo ficticio)

| Consulta | Resultado verificable |
| --- | --- |
| Mostrame la evolución mensual de facturación del 2026-10-01 al 2026-12-18 | Línea: octubre 12.000, noviembre 28.500, diciembre 79.500 ARS |
| Mostrame un gráfico de los 5 mejores clientes por facturación del 2026-12-01 al 2026-12-18 | Barras: Cliente ficticio 03 (33.000), 01 (25.500), 02 (21.000) ARS |
| Mostrame ventas por producto en diciembre, ordenadas por facturación | Barras; facturación histórica de líneas, sin envío (77.500 ARS de total del fixture) |
| Dame el resumen de ventas de diciembre de 2026 | Tarjetas: 79.500 ARS, 3 pedidos válidos, 1 cancelado |

Verificar los valores desplegables, repreguntas, editar el turno y probar en viewport móvil. Si Gemini no invoca una herramienta que produzca partes, se conserva sólo el texto. Consultas generales, privadas y de catálogo no generan visualizaciones en este bloque.

## 6.4–6.5 — tablas, KPI y exportación de resultados

- El detalle debajo de cada gráfico pasa a ser una tabla semántica con todas las columnas verificadas: cliente, venta y pedidos; agrupación, pedidos, importe y cancelados; producto/categoría, unidades, facturación, margen y filas sin costo. Conserva nulos y negativos. No deriva totales globales de un top o una página parcial.
- Búsqueda local por la primera columna (sin distinguir tildes ni mayúsculas), orden ascendente/descendente por encabezados, nulos al final, empates estables y paginación compartida de 5 filas. El gráfico mantiene la consulta original; los filtros sólo afectan la tabla y la descarga. Se informa si las filas recibidas son un subconjunto. El detalle sigue disponible ante un fallo del gráfico.
- Resumen de ventas: siete KPI, incluidos ticket promedio (importe bruto con envío / pedidos no cancelados) y tasa de cancelación (cancelados / [válidos + cancelados] × 100); ambos con dos decimales de precisión y nulos si el denominador es cero. No son cobros ni utilidad neta.
- Exportación CSV por bloque, con UTF-8 BOM, punto y coma, coma decimal y números sin formato de moneda ni miles. Incluye todos los resultados filtrados en el orden seleccionado, no sólo la página visible; conserva origen ficticio, fechas, criterios originales, búsqueda, orden y cantidades totales/recibidas/exportadas. El resumen exporta las siete métricas con unidad. Margen/tasas desconocidos quedan vacíos y los negativos mantienen su signo. Cadenas se delimitan/escapan y prefijan con apóstrofo ante posibles fórmulas (defensa adicional, no garantía universal entre hojas de cálculo; [OWASP CSV Injection](https://owasp.org/www-community/attacks/CSV_Injection)). Sin registros, descarga deshabilitada. No se descarga código, texto libre de Gemini ni datos externos.
- CSV (compatible con importación a Excel según separador regional), no XLSX nativo, PDF ni exportación de imagen en este lote. Sin dependencia, API, permisos, migración ni llamadas adicionales al proveedor. Persistencia de visualizaciones y reconstrucción después de recargar continúan pendientes en 6.6.

### QA 6.4–6.5

- En el agente ficticio, pedir ventas por producto de diciembre 2026; verificar columnas, buscar "clasica", ordenar por unidades o importe en ambas direcciones, borrar búsqueda y descargar. La facturación de líneas completa suma 77.500 ARS sin envío.
- Ranking diciembre: Cliente ficticio 03, 01, 02; comprobar orden y CSV. Pedir resumen del mes: facturación 79.500 ARS, 3 no cancelados, ticket 26.500 ARS, 1 cancelado, tasa 25%. Consultar período sin pedidos: ticket/tasa no informados, no cero.
- Revisar CSV con separador ';', decimal ',' y UTF-8. Verificar que filas exportadas coinciden con todas las coincidencias, que resultados parciales no aparecen como completos y que no se modifica el gráfico al buscar/ordenar. QA de paginación con más de cinco filas, costos desconocidos y márgenes negativos mediante fixtures automatizados.

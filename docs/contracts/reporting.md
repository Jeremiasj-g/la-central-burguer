# Contratos de consulta y margen histórico

Clasificación interna; no enviar a proveedores. Auditoría estática del código de main al 19/12/2026 (base 2d6abae). Identifica entradas, resultados, errores y efectos observados en las fuentes enlazadas; no equivale a ensayo de producción. No registrar ejemplos reales.

## Lecturas

`getReportData(filters: ReportFilters): Promise<ReportDataset>` retorna orders, items, settledDeliveryCommissions y el agregado externo PedidosYa. `getReportOrdersPage` aplica filtros y pagina órdenes; `getCompleteReportData` conserva todos los estados para exportación/consulta completa. No usar página parcial para calcular agregado histórico. `getConfirmedPaymentCollections` llama a admin_payment_collections_summary con from_ts/to_ts; mide movimientos de cobro, no ingreso por creación de pedido.

- status valid excluye cancelado; aceptado exacto y cancelado exacto disponibles; all no restringe. Pendiente no se excluye de valid por defecto. Filtros de fecha y origen deben mantenerse al comparar.
- paymentMethod combinado usa payment_preference; efectivo/transferencia excluyen combinado. PedidosYa se selecciona exclusivamente por origen y se excluye con filtros internos de pago/entrega. El resumen externo agrega el ingreso oficial de todos los estados (incluidos ajustes), sin generar órdenes internas ni imputar costos o unidades. Véase [contrato de importación](../pedidosya-v2.md). No interpretar preferencia como cobro.
- Los servicios pueden fallar en cualquier etapa de lectura: rechazar resultado incompleto y no informar cero como sustituto.

## Análisis de margen

`analyzeProductMargins(dataset): ProductMarginAnalysis` excluye líneas de pedidos cancelados. Agrupa por productId (o nombre/categoría si id ausente). Una línea cubierta exige status complete y unitCostSnapshot/totalCostSnapshot no nulos y finitos. Distingue reconstrucciones de costo (backfill_current/backfill_client_confirmed).

| Salida | Significado |
| --- | --- |
| sales / revenue | Total de líneas válidas, sin envío |
| cost | Costos conocidos de líneas cubiertas |
| coveredRevenue / uncoveredRevenue | Ingreso con/sin costo conocido |
| grossMargin / margin | ingreso cubierto menos costo conocido |
| marginPercent | margen / ingreso cubierto × 100 si positivo, si no 0 según utilidad |
| complete | uncoveredUnits === 0 |
| estimatedUnits | suma de unidades con costo reconstruido |
| unitCost | costo/unidades conocidas si sin faltantes y denominador positivo; si no null |

Los importes de salida se redondean a 2 decimales; porcentaje no es utilidad neta. No imputar cero a una línea sin costo. El exportador genera filas de líneas históricas, con fecha civil Argentina. Si el pedido padre no existe se omite. Presentar cobertura y restricciones de filtros junto a la salida.

## QA a ejecutar

- [ ] Pedido cancelado no aporta a margen; pedido pendiente depende del filtro de dataset.
- [ ] Línea sin snapshot se refleja en cobertura y no inventa margen.
- [ ] Costos reconstruidos se señalan como estimados.
- [ ] Comparar fecha de cobro y fecha de pedido con límites de período correctos.

Fuentes: [servicio](../../src/features/reportes/services/reportes.service.ts), [margen y exportación](../../src/features/reportes/utils/product-margin.utils.ts), [reglas](../business/reportes.md), [glosario](../business/glossary.md).

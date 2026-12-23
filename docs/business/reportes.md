# Dashboard, reportes y rentabilidad

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

`/admin/dashboard` y `/admin/reportes`. Visualizaciones y exportaciones sobre datos históricos; filtros por período, canal, estado, modalidad y pago.

## Historias de usuario

- Como administrador quiero comparar facturación y recaudación.
- Como administrador quiero medir rentabilidad sin inventar costos faltantes.

## Reglas de negocio

- Reporte general status valid excluye cancelado (incluye pendiente si coincide). CRM aplica otra definición; explicitar filtro.
- Facturación de pedidos = suma de orders.total válidos, incluye envío. Facturación de líneas = suma de order_items.total, excluye envío.
- Margen bruto histórico sobre cobertura = ingresos de líneas con snapshot completo menos sus costos históricos. Porcentaje = margen / ingresos cubiertos × 100 cuando denominador positivo.
- analyzeProductMargins informa ingresos/unidades sin cobertura; costo unitario sólo si todas las unidades están cubiertas; backfill se identifica como estimado.
- La recaudación confirmada se obtiene por fecha de cobro, no de venta; no equivale a utilidad neta.
- Desde la primera versión de [PedidosYa](../pedidosya-v2.md), el canal externo se integra por origen y período. El neto oficial incluye ajustes de cancelaciones; no equivale a utilidad ni a un depósito confirmado. Los pedidos externos no se convierten en ventas internas ni aportan unidades, costos o métodos de pago/entrega. Los filtros de pago y entrega excluyen el canal externo; el origen PedidosYa no combina esos filtros. Comisiones de reparto liquidadas se consultan separadamente; no descontar costos no observados arbitrariamente.
- Exportación de margen genera filas por línea con fechas Argentina; no tomar precios actuales como históricos.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Consultar dataset | ReportFilters | ReportDataset: orders, items, settledDeliveryCommissions, pedidosYaFinance |
| Paginar pedidos | filtros y paginación | filas, total |
| Calcular margen | ReportDataset | ProductMarginAnalysis con cobertura y filas |
| Consultar cobros confirmados | período | resumen RPC admin_payment_collections_summary |

## Seguridad y límites

Datos comerciales privados. Diferenciar medida, período, estado, fuente y cobertura; no prometer coincidencia de métricas con filtros diferentes.

## Criterios de aceptación (a ejecutar)

- [ ] Cancelado excluido del agregado válido.
- [ ] Importe de ítems más envío coincide con total cuando corresponde al contrato del pedido.
- [ ] Sin snapshot se informa cobertura incompleta.
- [ ] Comparar fecha argentina con límites de período.
- [ ] Exportar y reconciliar documentación vs resultado de servicio.

## Fuentes de verdad

- [`src/features/reportes/services/reportes.service.ts`](../../src/features/reportes/services/reportes.service.ts)
- [`src/features/reportes/utils/product-margin.utils.ts`](../../src/features/reportes/utils/product-margin.utils.ts)
- [`src/shared/constants/navigation.ts`](../../src/shared/constants/navigation.ts)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

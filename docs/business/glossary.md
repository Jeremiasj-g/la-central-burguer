# Glosario comercial y semántica de métricas

Clasificación interna; no autorizado para proveedor. Definiciones verificadas en servicios de reporte, CRM y tipos del corte main 013e1c7.

| Término | Significado y criterio |
| --- | --- |
| Venta bruta de pedidos | Suma de total de pedidos del conjunto filtrado; incluye envío. En reporte general válido: no cancelado. |
| Venta de productos | Suma de total de líneas válidas; no incluye envío. |
| Pedido válido CRM | Aceptado o posterior, excluye pendiente y cancelado; no equivale a filtro reporte general. |
| Ticket promedio | Numerador y denominador deben compartir filtro y período; especificar si incluye envío. Si no hay pedidos, no dividir por cero. |
| Recaudación | Movimientos de cobro confirmados, según fecha y correcciones; no total de pedidos. |
| Preferencia / plan de pago | Forma o distribución prevista; no acredita recepción de dinero. |
| Costo unitario ingrediente | Importe por unidad base vigente; no es costo histórico de una venta. |
| Costo de elaboración | Suma de línea normalizada y componentes completos; incompleto si falta información. |
| Margen bruto de producto | Ingreso cubierto menos costo snapshot conocido; no utilidad neta. |
| Margen porcentual | Margen / ingreso cubierto × 100 si denominador positivo. Indicar cobertura. |
| Costo estimado | Snapshot reconstruido (backfill_current o backfill_client_confirmed); no equiparar a observado al vender. |
| Cliente recurrente CRM | Dos o más pedidos válidos, sin ventana temporal en ficha actual. |
| Cliente comercial vs registrado | Dos perspectivas que pueden compartir pedido; no sumar sin deduplicar. |
| Canal | Origen del pedido, no medio de pago ni método de entrega. |
| Precio vigente vs histórico | Catálogo actual vs importe guardado por línea, con descuento aplicado. |
| Fecha civil | Interpretar períodos de informes por zona Argentina y explicitar rango. |
| Baja lógica | Marca de eliminación que conserva relaciones históricas. |

Referencias: [reportes](reportes.md), [clientes](clientes.md), [cobros](cobros.md), [recetas](ingredientes-recetas.md), [ventas](ventas.md).

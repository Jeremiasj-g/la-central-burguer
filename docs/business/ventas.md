# Venta mostrador y canales

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

`/admin/venta-mostrador`; ventas de mostrador; pedidos web comparten orders/order_items. El canal externo usa exclusivamente el reportador [PedidosYa](../pedidosya-v2.md) en /admin/pedidosya.

## Historias de usuario

- Como cajero autorizado quiero registrar venta para retiro o consumo local.
- Como administrador quiero consultar y filtrar ventas sin duplicar canales.

## Reglas de negocio

- Modalidades mostrador takeaway/dine_in; notas conservan modalidad según servicio.
- El registro manual de PedidosYa no se ofrece en la interfaz de esta versión. Los reportes oficiales importados quedan separados de orders; las RPC históricas se conservan sin crear ventas internas ni asumir depósito bancario.
- La RPC admin_save_counter_sale exige actor admin, requestKey, 1–50 líneas e importe esperado; rechaza cambio de precio y reuso de clave con datos distintos.
- Edición exige versión actual y no permite venta mixta ni venta con plan/cobros registrados.
- Pago combinado condicionado a configuración; no asumir habilitado en entorno.
- Ventas no canceladas y cobros confirmados son indicadores distintos.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Crear / editar mostrador | CreateCounterSaleInput, requestKey, expectedTotal, expectedUpdatedAt para edición | CounterSaleResult con orderId/orderCode/total; error si cambia precio |
| Importar PedidosYa | reporte oficial XLSX/CSV | admin_import_pedidosya; nuevos, actualizados y omitidos; rechazo íntegro si hay errores |
| Listar | filtros estado, pago, modalidad, búsqueda, orden, página | CounterSalesPage |
| Cancelar | id, canal, versión opcional | cambio de estado o error |

## Seguridad y límites

No hay autorización para enviar datos de ventas o clientes a Gemini gratuito. La propuesta ampliada multicanal contiene aspectos futuros; no afirmar API externa ni liquidación automática.

## Criterios de aceptación (a ejecutar)

- [ ] Repetir la misma operación no duplica venta.
- [ ] Venta con cobro registrado no se edita por RPC simple.
- [ ] PedidosYa se distingue en reporte y no se imputa a reparto.

## Fuentes de verdad

- [`src/features/venta-mostrador/services/venta-mostrador.service.ts`](../../src/features/venta-mostrador/services/venta-mostrador.service.ts)
- [`supabase/migrations/20261213011509_counter_sales_atomic_and_page.sql`](../../supabase/migrations/20261213011509_counter_sales_atomic_and_page.sql)
- [`docs/VENTAS_MULTICANAL_V2.md`](../../docs/VENTAS_MULTICANAL_V2.md)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

# Pedidos y checkout

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

`/menu`, carrito y confirmación; `/admin/pedidos`. Usuario prepara el pedido, servidor valida y registra, WhatsApp comparte el detalle.

## Historias de usuario

- Como cliente quiero confirmar un pedido sin perder mi borrador.
- Como administrador quiero revisar, editar o cancelar pedidos con trazabilidad.

## Reglas de negocio

- El carrito local no es una venta. Borrador checkout vence después de 24 horas y se limpia tras confirmación.
- Delivery requiere GPS y cotización vigente; retiro no necesita cotización.
- Servidor recibe identificadores y cantidades y recalcula con datos PostgreSQL; total cliente no es autoridad.
- Estados tipados: pendiente, aceptado, en_preparacion, listo, en_camino, entregado, cancelado. No deducir transiciones válidas sólo del enum.
- Las líneas guardan nombre/precio/categoría y datos históricos de costo; separar notas de cambios de catálogo.
- Editar usa versión updated_at esperada y RPC; cancelar actualiza estado con protección de concurrencia cuando se informa la versión.
- WhatsApp se construye a partir del pedido persistido; no prueba cobro ni envío externo exitoso.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Confirmar pedido | nombre/teléfono, entrega, pago, productos/cantidades; GPS y token si aplica | POST /api/orders; pedido y claimToken opcional; errores HTTP en servidor |
| Listado | búsqueda, estado, entrega, orden, página | admin_orders_page; filas y total |
| Editar ítems | order id, expected_updated_at, requested_items | RPC admin_edit_order_items; conflicto si desactualizado |
| Cancelar | id, expectedUpdatedAt opcional | estado cancelado o error |

## Seguridad y límites

Datos del cliente, token de reclamo, ubicación y observaciones son privados. No exponerlos a modelos ni asumir que el listado de estados autoriza cualquier transición.

## Criterios de aceptación (a ejecutar)

- [ ] Cotización vencida no permite confirmar delivery.
- [ ] Precio modificado se valida en el servidor.
- [ ] Edición concurrente no sobrescribe silenciosamente.
- [ ] Pedido cancelado no se suma a facturación válida.

## Fuentes de verdad

- [`src/features/checkout/services/checkout.service.ts`](../../src/features/checkout/services/checkout.service.ts)
- [`src/app/api/orders/route.ts`](../../src/app/api/orders/route.ts)
- [`src/features/pedidos/services/pedidos.service.ts`](../../src/features/pedidos/services/pedidos.service.ts)
- [`docs/PERSISTENCE_POLICY.md`](../../docs/PERSISTENCE_POLICY.md)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

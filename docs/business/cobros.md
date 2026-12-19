# Cobros y saldos

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

Pedidos y venta mostrador; consulta de cobros en reportes. Diferencia preferencia de pago, distribución y movimientos.

## Historias de usuario

- Como administrador quiero registrar dinero efectivamente verificado y corregirlo con motivo.
- Como administrador quiero conocer el saldo sin confundir facturación con caja.

## Reglas de negocio

- orders.payment_method y payment_preference no acreditan dinero recibido.
- order_payment_plans separa importes de efectivo/transferencia previstos; order_payment_movements registra eventos confirmados con clave idempotente.
- Corrección/reversión y reintegro son operaciones explícitas; conservar trazabilidad y no tratar plan como movimiento.
- La suma de cobros debe basarse en movimientos y considerar correcciones, no en total de pedidos.
- Métodos efectivo y transferencia; combinado condicionado a configuración y PedidosYa es canal/medio distinto.
- El reporte de recaudación usa admin_payment_collections_summary por fecha de cobro, no fecha de creación de pedido.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Consultar estado | orderId | pedido, plan, movimientos; error si inaccesible |
| Definir plan | id, transfer, cash | admin_set_order_payment_plan; valida distribución |
| Confirmar cobro | pedido, método, importe, requestKey | movimiento confirmado o rechazo |
| Revertir/reintegrar | movimiento, motivo, requestKey | corrección explícita; sin borrar historial |
| Consultar recaudación | from_ts/to_ts | resumen movimientos |

## Seguridad y límites

Información financiera privada. El documento de rollout es histórico; código con RPC no demuestra que flags ni migraciones estén activos en producción. No inferir saldo de pedidos legacy sin movimientos.

## Criterios de aceptación (a ejecutar)

- [ ] Un pago preferido no aparece como confirmado.
- [ ] Reintento de una confirmación no duplica dinero.
- [ ] Reversión/Reintegro conserva trazabilidad.
- [ ] Venta y cobro en días distintos se reportan por su fecha.

## Fuentes de verdad

- [`src/features/payments/services/admin-payments.service.ts`](../../src/features/payments/services/admin-payments.service.ts)
- [`src/features/reportes/services/reportes.service.ts`](../../src/features/reportes/services/reportes.service.ts)
- [`docs/unified-payments-rollout.md`](../../docs/unified-payments-rollout.md)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

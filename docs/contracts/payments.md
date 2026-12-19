# Contrato de cobros y correcciones

Clasificación interna; no enviar a proveedores. Auditoría estática del código de main al 19/12/2026 (base 2d6abae). Identifica entradas, resultados, errores y efectos observados en las fuentes enlazadas; no equivale a ensayo de producción. No registrar ejemplos reales.

| RPC | Argumentos | Resultado SQL observado |
| --- | --- | --- |
| admin_set_order_payment_plan | target_order_id uuid, transfer_value y cash_value numeric | jsonb con distribución; servicio void |
| admin_confirm_order_payment | target_order_id uuid, payment_method enum, payment_amount numeric, request_key uuid | movementId y repeated boolean; servicio void |
| admin_reverse_order_payment | target_movement_id uuid, correction_reason text, request_key uuid | movementId y repeated boolean; servicio void |
| admin_refund_order_payment | target_movement_id uuid, refund_reason text, request_key uuid | movementId y repeated boolean; servicio void |

Los servicios requieren configuración de Supabase y lanzan error si la RPC falla. La lectura `getAdminOrderPaymentState(orderId)` combina total/estado/preferencia, plan, movimientos confirmados y resumen. `legacy` identifica ausencia de preference, no acredita dinero. El cálculo convierte a centavos, suma payment y resta otros tipos de movimiento, separa efectivo/transferencia y calcula pending/overpaid no negativos y estado sin_cobrar/parcial/cobrado/excedente.

## Restricciones verificadas en las migraciones consultadas

- Cada operación exige admin; error 42501. SQL define permiso EXECUTE para authenticated y revoca public/anon. La autorización real ocurre dentro de función.
- Plan: importes no negativos, 2 decimales, suma exacta del total; no inferior a lo confirmado, no cancelados ni reparto asignado. 22023 ante incumplimiento.
- Confirmación: monto positivo, exactitud a centavos, plan previo, no superior a saldo por medio, no pedido cancelado; efectivo delivery requiere confirmación del repartidor. Bloquea pedido para concurrencia; misma clave con mismo movimiento repite resultado, diferente carga se rechaza.
- Reversión y reintegro: motivo de al menos 8 caracteres, movimiento original de tipo payment; no duplicar corrección; casos de delivery requieren revisión y se rechaza reparto activo/rendido según RPC. El reintegro documenta un regreso efectivo del dinero, no ordena transferencia bancaria. No confundir devolución real con simple corrección.

## QA a ejecutar

- [ ] Plan no acredita dinero. Distribución y total coinciden al centavo.
- [ ] Reintentos de confirmación no duplican recaudación; dos solicitudes simultáneas no exceden saldo.
- [ ] Reversión/reintegro una sola vez y motivo obligatorio.
- [ ] Rechazo de sesión sin permiso y de dinero de reparto no elegible.

Fuentes: [servicio](../../src/features/payments/services/admin-payments.service.ts), [utilidad](../../src/features/payments/utils/payment.utils.ts), [transacciones](../../supabase/migrations/20261107200000_admin_payment_transactions.sql), [reintegro](../../supabase/migrations/20261107224000_payment_refund_audit.sql), [pruebas SQL disponibles](../../supabase/tests/20261107_admin_payment_transactions.sql), [reglas](../business/cobros.md). Las migraciones citadas deben contrastarse con reemplazos posteriores antes de garantizar comportamiento en un entorno.

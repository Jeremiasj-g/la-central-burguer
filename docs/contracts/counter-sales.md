# Contrato de ventas de mostrador

Clasificación interna; no enviar a proveedores. Auditoría estática del código de main al 19/12/2026 (base 2d6abae). Identifica entradas, resultados, errores y efectos observados en las fuentes enlazadas; no equivale a ensayo de producción. No registrar ejemplos reales.

## Crear/editar venta

Servicio `createCounterSale(input)` / `updateCounterSale(orderId,input)`, RPC `admin_save_counter_sale(payload jsonb)` (la RPC de PedidosYa es distinta y queda fuera de este contrato).

| Campo | Tipo / validación |
| --- | --- |
| requestKey | Identificador de operación obligatorio; se conserva al reintentar idéntico payload |
| orderId | UUID de venta al editar; null al crear |
| expectedUpdatedAt | Versión temporal obligatoria al editar |
| expectedTotal | Número JSON, 0 a 9.999.999.999,99, máximo 2 decimales; servidor compara el total recalculado |
| customerName / customerPhone / notes | Nombre hasta 120, teléfono hasta 40, notas hasta 950 caracteres; teléfono normalizado válido o marcador sin teléfono |
| serviceMode | takeaway o dine_in |
| paymentMethod | efectivo, transferencia o combinado (activación condicionada) |
| transferAmount | Numérico de hasta 2 decimales si combinado |
| items | Array 1–50 líneas; productId y quantity entero 1–99 por línea; sin productos repetidos |

Resultado de servicio: `CounterSaleResult = { orderId:string, orderCode:string, total:number }`. No existe respuesta parcial válida. El servicio rechaza resultado sin identificador/código o total finito.

## Condiciones y errores observados

- 42501: sesión ausente o actor no admin. RPC SECURITY DEFINER con search_path vacío y EXECUTE restringido a authenticated.
- 22023: payload incorrecto, clave reutilizada con otros argumentos, forma de pago/modalidad inválida, duplicados, producto no disponible, edición de venta mixta o venta con cobros/plan, líneas históricas duplicadas.
- 40001: precio cambiado, venta cancelada o versión obsoleta. Volver a consultar antes de aceptar nuevo total.
- Otros errores de transporte/BD: servicio propaga mensaje; no interpretar como rollback confirmado sin verificar resultado.

La RPC bloquea edición concurrente, conserva idempotencia por actor y payload y calcula total desde catálogo/precios históricos según operación. No actualizar order_items manualmente ni confundir precio esperado con autoridad. La edición no borra cobros.

## Listado

`admin_counter_sales_page(p_search,p_status,p_payment,p_mode,p_sort,p_desc,p_page)`: texto hasta 200; estados all/entregado/cancelado, pagos all/efectivo/transferencia/combinado, modalidad all/takeaway/dine_in, orden date/code/customer/payment/units/total/status, descendencia booleana, página 1–100000. Devuelve página con filas, total y tamaño; validación error 22023, acceso 42501.

## QA a ejecutar

- [ ] Repetición idéntica no duplica; cambiar payload con misma clave se rechaza.
- [ ] Cantidad 0/100, 51 líneas y productos repetidos se rechazan.
- [ ] Precio recalculado diferente produce conflicto; versión obsoleta no sobrescribe.
- [ ] No permite editar venta con cobros o plan; no admin rechazado.

Fuentes: [servicio](../../src/features/venta-mostrador/services/venta-mostrador.service.ts), [RPC y listado](../../supabase/migrations/20261213011509_counter_sales_atomic_and_page.sql), [pruebas existentes](../../tests/mostrador/admin.test.cjs), [reglas](../business/ventas.md).

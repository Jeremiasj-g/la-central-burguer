# Descuentos y campañas

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

`/admin/descuentos`. Campañas porcentuales o de precio fijo sobre categorías o productos según configuración.

## Historias de usuario

- Como administrador quiero programar campañas y pausar ofertas.
- Como cliente quiero que el total refleje el precio efectivo válido.

## Reglas de negocio

- Vigencia por fecha civil local inclusiva; al pausar/vencer aplica precio habitual u otra campaña.
- No se acumulan campañas: menor importe final, nunca mayor que el precio habitual.
- Porcentual redondeado al peso; precio fijo conserva centavos. Desempate: porcentaje nominal mayor, creación más antigua, id.
- Costo actual y campañas superpuestas sirven para alertas informativas; no predicen margen neto ni costos futuros.
- Snapshot de línea conserva campaña, título, precio original, precio cobrado y descuento.
- Aplicación documentada: menú, carrito, checkout, edición de pedidos y venta mixta mostrador; no asumir extensión a venta simple ni PedidosYa.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Listar campañas | sesión administrativa | CategoryDiscountCampaign[] |
| Guardar campaña | CategoryDiscountInput, id y updatedAt esperado opcionales | guardado o conflicto de concurrencia |
| Pausar / eliminar | id y versión esperada | cambio de estado / eliminación según servicio |
| Precio efectivo | producto, fecha, campañas habilitadas | una oferta efectiva; no sumar descuentos |

## Seguridad y límites

No usar condiciones o porcentajes reales en proveedor sin aprobación; alcance histórico debe contrastarse con SQL vigente antes de ampliarlo.

## Criterios de aceptación (a ejecutar)

- [ ] Dos campañas simultáneas no se suman.
- [ ] Una campaña vencida no cambia el precio actual de catálogo.
- [ ] Un pedido anterior conserva importe cobrado.

## Fuentes de verdad

- [`src/features/promociones/services/descuentos.service.ts`](../../src/features/promociones/services/descuentos.service.ts)
- [`docs/fixed-price-campaigns.md`](../../docs/fixed-price-campaigns.md)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

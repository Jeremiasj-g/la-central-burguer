# Delivery y reparto

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

Cotización en checkout y `/admin/delivery`, `/delivery`. Navegación marca administración de delivery como desarrollo; no implica habilitación operativa.

## Historias de usuario

- Como cliente quiero una cotización válida para mi ubicación.
- Como administrador/repartidor autorizado quiero gestionar asignaciones y rendiciones.

## Reglas de negocio

- Servicio de cotización llama POST /api/delivery/quote; resultado necesita quoteToken y vencimiento.
- GPS, distancia de ruta, distancia recta y proveedor son conceptos separados; no usar Haversine como sustituto automático del precio real.
- Asignación al repartidor, eventos, compensación y liquidación son entidades distintas.
- Estados tipados: assigned, accepted, picked_up, in_transit, rejected_by_customer, delivered, cancelled. Las transiciones permitidas son las de RPC, no cualquier combinación.
- Liquidación tiene estados draft, paid, cancelled. No confundir compensación de repartidor con venta ni recaudación del local.
- PedidosYa no genera reparto propio por defecto; los reportes de modalidad excluyen dicho canal cuando filtran entrega.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Cotizar | lat/lng | DeliveryQuote con token o error; sin cache cliente |
| Asignar | pedido, repartidor, nota/comisión opcional | id de asignación o error |
| Avanzar estado | assignment_uuid, next_status | RPC driver_advance_delivery |
| Liquidar | driver_uuid, período, notas | id; marcar pagada o cancelar por RPC separada |

## Seguridad y límites

GPS, rutas de clientes, teléfono, identidades y comisiones son restringidos. No se verificó despliegue ni protocolo exacto de todas las transiciones.

## Criterios de aceptación (a ejecutar)

- [ ] Token de cotización vencido se rechaza.
- [ ] Repartidor no opera asignación ajena.
- [ ] No imputar PedidosYa como delivery propio.
- [ ] Liquidación pagada conserva importes históricos.

## Fuentes de verdad

- [`src/features/delivery/services/delivery.service.ts`](../../src/features/delivery/services/delivery.service.ts)
- [`src/features/checkout/services/checkout.service.ts`](../../src/features/checkout/services/checkout.service.ts)
- [`src/features/reparto/services/delivery-admin.service.ts`](../../src/features/reparto/services/delivery-admin.service.ts)
- [`src/shared/constants/navigation.ts`](../../src/shared/constants/navigation.ts)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

# Clientes y cuentas

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

`/admin/clientes`, `/mi-cuenta` y activación de cuenta. Directorio y ficha comercial con historial.

## Historias de usuario

- Como administrador quiero distinguir clientes comerciales de cuentas registradas.
- Como cliente autenticado quiero acceder a mis propios pedidos.

## Reglas de negocio

- Comercial: customers.id → orders.customer_id. Registrado: customer_accounts.user_id → customer_order_links.order_id.
- Las perspectivas pueden solaparse: no sumar los dos directorios como clientes únicos.
- CRM define válidos como aceptados y estados posteriores, excluyendo pendientes y cancelados; difiere del reporte general no cancelado.
- Recurrencia = al menos dos pedidos válidos sin ventana temporal en ficha CRM. Importe histórico incluye envío; productos de ficha excluyen envío.
- Directorio pagina de 10; búsqueda literal sin tildes, filtro por actividad y orden estable; no confiar en contador desnormalizado.
- Cuenta registrada no se fusiona por nombre, teléfono o email. La vinculación/reclamo tiene sus propias RPC y tokens.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Directorio | kind, search, activity, sort, descending, page | DirectoryPage |
| Ficha CRM | kind/id y filtros separados para pedidos/productos | CustomerCrm |
| Historial propio | sesión de cliente | my_customer_orders; sólo pedidos vinculados |
| Reclamar pedido | claim_token | claim_my_customer_order; resultado booleano |

## Seguridad y límites

PII, tokens, direcciones, teléfonos e emails no son material de RAG. No inferir identidad por similitud de nombre.

## Criterios de aceptación (a ejecutar)

- [ ] Un pedido solapado no duplica compradores en un agregado.
- [ ] Pendiente y cancelado no cuentan en métricas CRM.
- [ ] Una cuenta no ve pedidos no vinculados.

## Fuentes de verdad

- [`src/features/clientes/services/customer-crm.service.ts`](../../src/features/clientes/services/customer-crm.service.ts)
- [`docs/customer-crm.md`](../../docs/customer-crm.md)
- [`src/app/api/orders/route.ts`](../../src/app/api/orders/route.ts)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

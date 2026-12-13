# Clientes: ficha comercial (CRM)

- El directorio administrativo obtiene páginas de 10 registros, con búsqueda literal sin tildes, filtros de actividad y orden estable. Usa el número real de pedidos vinculados, no el contador histórico desnormalizado. No modifica ese contador ni los pedidos.
- Cuentas registradas: customer_accounts.user_id → customer_order_links.order_id. Clientes comerciales: customers.id → orders.customer_id. No se unifican por nombre, teléfono ni correo; un mismo pedido puede existir en ambas perspectivas, que no deben sumarse.
- Métricas: pedidos aceptados y estados posteriores, excluyendo pendiente y cancelado; importe histórico total (incluye envío), promedio por pedido, unidades, primera/última compra y favorito por unidades. No son cobros confirmados ni ganancias. Recurrencia = dos o más pedidos válidos, sin ventana temporal. El ranking agrupa por identificador y nombre histórico, por lo que un cambio de nombre puede aparecer separado.
- Historial: todos los estados visibles, detalle de productos y precios históricos, filtros de estado, orden y paginación. Productos: orden por nombre, unidades, número de pedidos e importe sin envío.
- Seguridad: RPC administrativas con autorización explícita auth.uid() + private.is_admin(), search_path vacío y EXECUTE restringido a authenticated. No se cambia el acceso público a perfiles ni pedidos. No hay tablas nuevas ni backfill.
- Reversión: restaurar frontend anterior; las dos RPC de lectura pueden permanecer sin uso o retirarse mediante migración, sin alterar historial.

# Historial de precios de productos

En Gestión de productos, la pestaña Historial de precios muestra los movimientos generales; el icono de historial de cada producto abre esa misma vista filtrada. Filtros combinables por producto y fechas locales de Argentina; paginación por ID (20 movimientos). Los registros de alta se distinguen de cambios; se muestran precio anterior, nuevo, variación, fecha y autor cuando está disponible.

La fuente es audit_logs, mediante el trigger existente products_audit. No se crean duplicados ni se reconstruyen eventos inexistentes. La RPC devuelve exclusivamente campos de precio de productos y exige un administrador activo. Incluye registros históricos disponibles antes de la instalación y futuros cambios; los nombres de producto proceden de la auditoría y el nombre de usuario del perfil actual. La vista general incluye productos archivados.

Los precios de catálogo no son necesariamente los precios efectivamente cobrados: order_items.unit_price y total son la fuente de verdad por venta, junto con sus descuentos y snapshots. No se actualizan pedidos, cobros, costos históricos ni recetas desde este historial. Para reconstruir rentabilidad faltante se necesita validar por fecha la composición, unidades y costos históricos de ingredientes; no usar el costo actual de forma indiscriminada.

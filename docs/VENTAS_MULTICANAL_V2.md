# Ventas multicanal — propuesta futura

## V1 solicitada
Registro manual PedidosYa en el punto de venta, catálogo y precios actuales, cantidades, historial, edición y cancelación, identidad roja y canal propio. Sin comisión, liquidación ni API. La venta bruta no implica cobro en caja ni reparto propio.

## Propuesta ampliada reservada
- Renombrar módulo a Ventas y reutilizar catálogo, carrito y componentes por canal: mostrador, web, PedidosYa y futuros canales.
- Precios opcionales por producto/canal con fallback al precio habitual; no duplicar recetas ni ingredientes.
- Fecha efectiva, referencia externa única por canal, registro retrospectivo y auditoría de modificaciones.
- Comisiones y cargos configurables según contrato; snapshots históricos. Distinguir venta bruta, ingreso neto estimado, costos de elaboración y margen; contemplar descuentos e impuestos.
- Reportes, dashboard y exportaciones por canal y consolidados: facturación, unidades, productos, costos y rentabilidad.
- Conciliación de liquidaciones externas, movimientos y diferencias; nunca inferir efectivo recibido ni generar repartos propios.
- Integración API sólo en fase posterior, si existe acceso autorizado y contrato compatible.
- Transacciones, idempotencia, duplicados, autorización, historial de precios/costos, pruebas SQL y concurrencia.

No activar estas ampliaciones sin aprobación del cliente.

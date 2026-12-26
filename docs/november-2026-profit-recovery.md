# Recuperación de rentabilidad — incidente de noviembre 2026

Reparación autorizada y ejecutada en producción el 13/12/2026. No es un backfill genérico ni una migración que deba ejecutarse automáticamente en otras bases.

- Incidente: 15/11/2026 21:17–21:20 ART; cantidades recuperadas el 13/12/2026 00:42 ART.
- Alcance: líneas de pedidos no cancelados, con costo faltante y snapshots nulos, de productos afectados directamente o mediante componentes, creadas en el intervalo.
- Composición de hamburguesas: 64 registros de ingredientes originales eliminados en el incidente, recuperados de auditoría. Otros ingredientes: último evento de su fila anterior a la venta. Componentes de promociones: filas actuales con creación y actualización anteriores a la venta; no había auditoría histórica de componentes, por lo que es una reconstrucción y no una captura original.
- Costo: último movimiento del historial de cada ingrediente a la fecha de la línea, contrastado con auditoría independiente del ingrediente. Conversión de unidades kg/gr y litro/ml. No se modifica el precio de venta.
- Resultado verificado: 18 líneas, 20 unidades, $304.500 de importe, $222.306,8743 de costo y $82.193,13 de margen bruto.
- Fuente diferenciada: backfill_historical_audit. El módulo de reportes y Excel identifican el costo reconstruido; los snapshots completos preexistentes y los pedidos cancelados no se modifican.
- Script revisado: supabase/scripts/repair_november_2026_profit.sql. Valida el alcance y los totales, conserva el resto de las columnas y aborta si las condiciones cambian. Se probó en transacción revertida antes de ejecutar la reparación definitiva.
- El backfill anterior para promociones sigue siendo una operación distinta, con valores actuales confirmados; no se ejecutó para esta reparación. No se reconstruyeron ventas ajenas al incidente.

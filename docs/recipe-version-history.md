# Historial de recetas

Desde el editor de recetas, Historial permite consultar cantidades, unidades, productos componentes, fecha y autor; se pagina de diez en diez. La restauración requiere confirmación y la última versión conocida, valida la composición con sync_product_recipe y genera una nueva versión vinculada a la original. No modifica precios, costos unitarios, ventas ni snapshots históricos.

La migración crea una versión inicial de cada producto vigente. No reconstruye automáticamente versiones anteriores: la auditoría antigua de ingredientes no documentaba todos los cambios de productos componentes. Las instantáneas JSON son una desnormalización deliberada para preservar composiciones completas e inmutables; se guardan únicamente cuando cambia la composición, incluso desde el catálogo. Los nombres se resuelven contra el catálogo actual. Las versiones no tienen acceso directo desde el cliente; las RPC exigen administrador. Las recetas existentes y las ventas permanecen intactas.

Pruebas SQL reversibles: supabase/tests/recipe_version_history.sql. Ejecutar solo en desarrollo. Para desactivar la función, retirar primero la UI y luego los triggers/RPC; conservar la tabla de versiones para no perder historia.

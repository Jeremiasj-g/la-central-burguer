# Catálogo y categorías

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

Menú público `/menu`; administración `/admin/productos` y `/admin/categorias`. El catálogo define oferta vigente, no ventas históricas.

## Historias de usuario

- Como cliente quiero explorar productos disponibles por categoría.
- Como administrador quiero alta, edición, activación y baja lógica sin destruir el historial.

## Reglas de negocio

- Categoría y producto son entidades separadas; el producto referencia una categoría.
- Activo, disponible, destacado y promoción son atributos diferentes. Baja lógica mediante deleted_at.
- El precio de catálogo es vigente; order_items conserva precio realmente vendido y descuentos.
- El historial de precios usa audit_logs; distingue alta y modificación, no inventa eventos anteriores; paginación de 20 movimientos.
- Imágenes se administran mediante Storage; no usar datos del navegador como catálogo real.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Listar catálogo | filtros de producto/categoría, estado | colección de productos/categorías; error si falla conexión |
| Crear o editar producto | CreateProductInput / UpdateProductInput | Product; guardado mediante RPC admin_save_catalog_product, errores de validación/conflicto |
| Eliminar categoría | id, no eliminada | baja lógica; rechazar si tiene productos vigentes |
| Historial de precio | producto opcional, fechas, cursor | eventos de precio; sólo admin |

## Seguridad y límites

Administración con sesión y autorización; exposición pública sólo mediante interfaces/políticas correspondientes. No publicar costos, configuración ni auditoría cruda.

## Criterios de aceptación (a ejecutar)

- [ ] Un producto archivado no aparece en listado vigente y conserva ventas antiguas.
- [ ] Cambiar precio no modifica order_items.
- [ ] Intentar borrar categoría referenciada se rechaza.

## Fuentes de verdad

- [`src/features/productos/services/productos.service.ts`](../../src/features/productos/services/productos.service.ts)
- [`src/features/categorias/services/categorias.service.ts`](../../src/features/categorias/services/categorias.service.ts)
- [`docs/product-price-history.md`](../../docs/product-price-history.md)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

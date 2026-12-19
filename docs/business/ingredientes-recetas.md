# Ingredientes, recetas y costos

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

`/admin/ingredientes` y `/admin/recetas`: ingredientes de insumo, costo unitario y composición directa o compuesta.

## Historias de usuario

- Como administrador quiero mantener costos unitarios y cantidades de receta.
- Como administrador quiero consultar y restaurar versiones sin reescribir ventas.

## Reglas de negocio

- Ingrediente tiene unidad base, tipo, costo unitario, estado y proveedor opcional; costo histórico en ingredient_cost_history.
- Unidad de receta se convierte a unidad base sólo entre kg/gr y litro/ml o misma unidad; una unidad incompatible no produce costo válido.
- Costo de línea = cantidad normalizada × costo unitario. Receta compuesta suma costo de ingredientes y cantidad × costo de productos componentes; el cálculo marca incompletitud si falta costo/receta o hay ciclo.
- La migración recipe_input_integrity rechaza duplicados, referencias circulares, cantidades inválidas y componentes con costo incompleto. Ingrediente hasta cuatro decimales; componente positivo hasta tres.
- Restaurar receta crea una versión nueva con verificación de versión vigente; no cambia precios de catálogo, ventas ni snapshots de costo.
- Snapshots históricos no se sustituyen automáticamente por costo actual; reconstrucciones explícitas deben identificarse.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Guardar ingrediente | nombre, tipo, unidad, costo, proveedor opcional | Ingredient; error por duplicado o costo inválido |
| Guardar receta | producto, ingredient_rows, component_rows | sincronización atómica sync_product_recipe |
| Restaurar versión | producto, versión, versión vigente esperada | nueva versión; conflicto si cambió |
| Recuperar costos faltantes | producto | cantidad recuperada; operación explícita |

## Seguridad y límites

No divulgar costos, proveedores ni recetas reales. Costo incompleto no equivale a cero; cálculo de receta no es ganancia neta.

## Criterios de aceptación (a ejecutar)

- [ ] 500 gr para base kg equivale a 0,5 kg.
- [ ] Receta compuesta se calcula sin doble conversión ni ciclo.
- [ ] Restauración no modifica snapshots de venta.
- [ ] Ingrediente asociado no se elimina.

## Fuentes de verdad

- [`src/features/ingredientes/services/ingredientes.service.ts`](../../src/features/ingredientes/services/ingredientes.service.ts)
- [`src/features/recetas/services/recetas.service.ts`](../../src/features/recetas/services/recetas.service.ts)
- [`src/features/recetas/utils/recipe-cost.utils.ts`](../../src/features/recetas/utils/recipe-cost.utils.ts)
- [`supabase/migrations/20261212154850_recipe_input_integrity.sql`](../../supabase/migrations/20261212154850_recipe_input_integrity.sql)
- [`docs/recipe-version-history.md`](../../docs/recipe-version-history.md)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.

# Contrato de composición de recetas

Clasificación interna; no enviar a proveedores. Auditoría estática del código de main al 19/12/2026 (base 2d6abae). Identifica entradas, resultados, errores y efectos observados en las fuentes enlazadas; no equivale a ensayo de producción. No registrar ejemplos reales.

## Guardar composición

`updateProductoReceta(input: UpdateRecipeInput): Promise<ProductRecipe>` llama a `sync_product_recipe(target_product_id uuid, ingredient_rows jsonb, component_rows jsonb)`. El servicio valida borrador y traduce las filas con el orden de cada array. Resultado RPC void; servicio reconstruye el resultado de dominio sólo después de éxito.

- Producto destino debe existir. Ingredientes y componentes no se repiten; validar existencia/estado y unidad compatible. Cantidad de ingrediente no negativa y hasta cuatro decimales (una cantidad no definida no representa costo completo).
- Componente requiere cantidad >0 y hasta tres decimales, producto no eliminado, receta/costo completos; no puede contener el destino ni generar dependencias circulares.
- Error 42501: no admin. 22023: payload inválido. 23514: cantidad/unidad incompatible o cantidad de componente inválida. P0001 u otro mensaje funcional por faltante, duplicado o ciclo. El servicio propaga error en lugar de presentar una receta guardada.
- Atomicidad de la sincronización en BD; las referencias históricas no se sustituyen con el costo vigente. La restauración de versiones usa producto, versión a restaurar y versión actual esperada; produce una nueva versión o rechaza conflicto.

## Cálculo determinista

`quantityInBaseUnit`: misma unidad conserva cantidad, kg/gr y litro/ml convierten por 1000, otra combinación devuelve null. `ingredientLineCost`: si falta ingrediente, cantidad <=0, costo <=0, valor no finito o unidad incompatible devuelve null. `draftRecipeCost`: suma líneas conocidas y componentes completos, redondea a 4 decimales; si falta alguna parte, `complete=false`. Recorrido recursivo controla ciclos y profundidad máxima de 20 elementos del camino. No usar costo parcial como costo completo.

## QA a ejecutar

- [ ] Conversión reversible de kg/gr y litro/ml; unidad incompatible no calcula.
- [ ] Duplicados y ciclo se rechazan; cantidad cero no produce costo completo.
- [ ] Restauración con versión desactualizada se rechaza; precio de catálogo no cambia.
- [ ] Snapshot histórico se conserva frente a cambio de costo actual.

Fuentes: [servicio](../../src/features/recetas/services/recetas.service.ts), [cálculo](../../src/features/recetas/utils/recipe-cost.utils.ts), [integridad SQL](../../supabase/migrations/20261212154850_recipe_input_integrity.sql), [prueba de versiones](../../supabase/tests/recipe_version_history.sql), [reglas](../business/ingredientes-recetas.md).

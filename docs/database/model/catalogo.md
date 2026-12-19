# Diccionario de datos — catalogo

Clasificación interna. Corte estático main 013e1c7 (19/12/2026). Las siguientes interfaces `Row` proceden del contrato TypeScript del cliente, no de una introspección de producción. `null` refleja nulabilidad declarada en ese contrato. No deducir PK, FK, índices, defaults, grants o RLS del tipo TypeScript; validar en migraciones vigentes antes de usar en código o autorizar consultas.

Fuente: [database.types.ts](../../../src/lib/supabase/database.types.ts). No se incluyen filas ni valores de configuración.

## categories

```ts
{ id: string; name: string; slug: string; description: string | null; icon_name: string | null; image_url: string | null; display_order: number; active: boolean; deleted_at: string | null; created_at: string; updated_at: string }
```

## products

```ts
{ id: string; category_id: string; name: string; slug: string; description: string; image_url: string; image_path: string | null; current_price: number; active: boolean; available: boolean; featured: boolean; is_promotion: boolean; display_order: number; deleted_at: string | null; created_at: string; updated_at: string }
```

## ingredients

```ts
{ id: string; name: string; type: IngredientType; unit: IngredientUnit; unit_cost: number; supplier: string | null; active: boolean; last_updated_at: string; deleted_at: string | null; created_at: string; updated_at: string }
```

## ingredient_cost_history

```ts
{ id: number; ingredient_id: string; ingredient_name: string; supplier: string | null; previous_unit_cost: number | null; new_unit_cost: number; previous_unit: IngredientUnit | null; unit: IngredientUnit; change_type: 'baseline' | 'initial' | 'updated'; changed_by: string | null; recorded_at: string }
```

## product_ingredients

```ts
{ id: string; product_id: string; ingredient_id: string; quantity: number | null; unit: IngredientUnit | null; display_order: number; created_at: string; updated_at: string }
```

## product_recipe_components

```ts
{ id: string; product_id: string; component_product_id: string; quantity: number; display_order: number; created_at: string; updated_at: string }
```

## category_discount_campaigns

```ts
{ id: string; title: string; category_ids: string[]; product_id: string | null; product_ids: string[]; discount_percent: number | null; mode: 'percentage' | 'fixed_price'; fixed_price: number | null; starts_on: string; ends_on: string; enabled: boolean; created_at: string; updated_at: string }
```



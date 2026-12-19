# Diccionario de datos — clientes

Clasificación interna. Corte estático main 013e1c7 (19/12/2026). Las siguientes interfaces `Row` proceden del contrato TypeScript del cliente, no de una introspección de producción. `null` refleja nulabilidad declarada en ese contrato. No deducir PK, FK, índices, defaults, grants o RLS del tipo TypeScript; validar en migraciones vigentes antes de usar en código o autorizar consultas.

Fuente: [database.types.ts](../../../src/lib/supabase/database.types.ts). No se incluyen filas ni valores de configuración.

## customers

```ts
{ id: string; full_name: string; phone: string; normalized_phone: string; email: string | null; default_address: string | null; default_latitude: number | null; default_longitude: number | null; order_count: number; last_order_at: string | null; created_at: string; updated_at: string }
```

## customer_accounts

```ts
{user_id:string;full_name:string;phone:string;address:string;created_at:string;updated_at:string}
```

## customer_order_links

```ts
{order_id:string;user_id:string;created_at:string}
```

## customer_order_claims

```ts
{order_id:string;token_hash:string;expires_at:string;claimed_at:string|null}
```



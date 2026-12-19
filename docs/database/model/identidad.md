# Diccionario de datos — identidad

Clasificación interna. Corte estático main 013e1c7 (19/12/2026). Las siguientes interfaces `Row` proceden del contrato TypeScript del cliente, no de una introspección de producción. `null` refleja nulabilidad declarada en ese contrato. No deducir PK, FK, índices, defaults, grants o RLS del tipo TypeScript; validar en migraciones vigentes antes de usar en código o autorizar consultas.

Fuente: [database.types.ts](../../../src/lib/supabase/database.types.ts). No se incluyen filas ni valores de configuración.

## profiles

```ts
{ id: string; full_name: string; phone: string | null; notes: string | null; active: boolean; archived_at: string | null; created_at: string; updated_at: string }
```

## roles

```ts
{ id: string; code: string; name: string; description: string | null; is_system: boolean; active: boolean; created_by: string | null; created_at: string; updated_at: string }
```

## permissions

```ts
{ id: string; code: string; name: string; module: string; description: string | null; is_system: boolean; active: boolean; created_at: string }
```

## role_permissions

```ts
{ role_id: string; permission_id: string; assigned_at: string }
```

## user_roles

```ts
{ user_id: string; role_id: string; assigned_by: string | null; assigned_at: string }
```

## audit_logs

```ts
{ id: number; actor_id: string | null; table_name: string; record_id: string | null; action: string; old_data: Json | null; new_data: Json | null; created_at: string }
```



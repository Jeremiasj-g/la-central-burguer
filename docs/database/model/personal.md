# Diccionario de datos — personal

Clasificación interna. Corte estático main 013e1c7 (19/12/2026). Las siguientes interfaces `Row` proceden del contrato TypeScript del cliente, no de una introspección de producción. `null` refleja nulabilidad declarada en ese contrato. No deducir PK, FK, índices, defaults, grants o RLS del tipo TypeScript; validar en migraciones vigentes antes de usar en código o autorizar consultas.

Fuente: [database.types.ts](../../../src/lib/supabase/database.types.ts). No se incluyen filas ni valores de configuración.

## staff_attendance

```ts
{ id:string; employee_id:string; work_date:string; attendance_kind:'present'|'absent'; approval_status:'pending'|'approved'; notes:string|null; rate_id:string|null; special_rate_id:string|null; amount_snapshot:number|null; approved_by:string|null; approved_at:string|null; created_at:string; updated_at:string }
```

El cliente de personal invoca RPC tipadas localmente; el contrato central no inventaría todas sus tablas. Consultar [servicio](../../../src/features/personal/services/staff-payroll.service.ts) y [documento V2](../../STAFF_PAYROLL_V2.md) para alcance; revisar migraciones específicas antes de describir columnas faltantes.

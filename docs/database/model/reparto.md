# Diccionario de datos — reparto

Clasificación interna. Corte estático main 013e1c7 (19/12/2026). Las siguientes interfaces `Row` proceden del contrato TypeScript del cliente, no de una introspección de producción. `null` refleja nulabilidad declarada en ese contrato. No deducir PK, FK, índices, defaults, grants o RLS del tipo TypeScript; validar en migraciones vigentes antes de usar en código o autorizar consultas.

Fuente: [database.types.ts](../../../src/lib/supabase/database.types.ts). No se incluyen filas ni valores de configuración.

## delivery_drivers

```ts
{ profile_id: string; vehicle_type: DeliveryVehicleType; active: boolean; started_at: string; notes: string | null; created_at: string; updated_at: string }
```

## delivery_driver_rates

```ts
{ id: string; driver_id: string; commission_percent: number; valid_from: string; valid_to: string | null; created_by: string | null; created_at: string }
```

## delivery_assignments

```ts
{ id: string; order_id: string; rate_id: string; status: DeliveryAssignmentStatus; assigned_by: string | null; assigned_at: string; accepted_at: string | null; picked_up_at: string | null; in_transit_at: string | null; delivered_at: string | null; cancelled_at: string | null; cancellation_reason: string | null; rejected_at: string | null; rejection_reason: string | null; created_at: string; updated_at: string }
```

## delivery_assignment_compensation

```ts
{ assignment_id: string; delivery_fee_snapshot: number; commission_percent_override: number | null; created_at: string }
```

## delivery_assignment_events

```ts
{ id: number; assignment_id: string; status: DeliveryAssignmentStatus; actor_id: string | null; note: string | null; created_at: string }
```

## delivery_settlements

```ts
{ id: string; driver_id: string; period_from: string; period_to: string; status: DeliverySettlementStatus; notes: string | null; created_by: string | null; paid_by: string | null; paid_at: string | null; created_at: string; updated_at: string }
```

## delivery_settlement_items

```ts
{ settlement_id: string; assignment_id: string; created_at: string }
```



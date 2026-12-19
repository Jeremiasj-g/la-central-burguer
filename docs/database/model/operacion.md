# Diccionario de datos — operacion

Clasificación interna. Corte estático main 013e1c7 (19/12/2026). Las siguientes interfaces `Row` proceden del contrato TypeScript del cliente, no de una introspección de producción. `null` refleja nulabilidad declarada en ese contrato. No deducir PK, FK, índices, defaults, grants o RLS del tipo TypeScript; validar en migraciones vigentes antes de usar en código o autorizar consultas.

Fuente: [database.types.ts](../../../src/lib/supabase/database.types.ts). No se incluyen filas ni valores de configuración.

## orders

```ts
{ id: string; order_code: string; customer_id: string | null; customer_name: string; customer_phone: string; customer_email: string | null; delivery_method: DeliveryMethod; address: string | null; customer_latitude: number | null; customer_longitude: number | null; delivery_distance_km: number | null; delivery_route_distance_km: number | null; delivery_straight_distance_km: number | null; delivery_route_duration_seconds: number | null; delivery_route_provider: string | null; delivery_travel_mode: string | null; delivery_route_via: string | null; delivery_route_quoted_at: string | null; delivery_maps_url: string | null; payment_method: OrderPaymentMethodCode; payment_preference: string | null; subtotal: number; delivery_cost: number; total: number; status: OrderStatus; notes: string | null; source: string; accepted_at: string | null; cancelled_at: string | null; created_at: string; updated_at: string }
```

## order_items

```ts
{ id: string; order_id: string; product_id: string | null; category_id: string | null; product_name: string; category_name: string | null; image_url: string | null; is_promotion: boolean; quantity: number; unit_price: number; total: number; note: string | null; discount_campaign_id: string | null; discount_campaign_title: string | null; discount_percent: number | null; original_unit_price: number | null; unit_cost_snapshot: number | null; total_cost_snapshot: number | null; cost_snapshot_status: 'complete' | 'missing' | null; cost_snapshot_source: 'order_insert' | 'order_edit' | 'backfill_current' | 'backfill_client_confirmed' | null; cost_snapshot_at: string | null; created_at: string }
```

## order_status_history

```ts
{ id: string; order_id: string; status: OrderStatus; description: string; changed_by: string | null; created_at: string }
```

## order_notification_reads

```ts
{ admin_id: string; order_id: string; read_at: string }
```

## order_payment_plans

```ts
{ order_id: string; transfer_amount: number; cash_amount: number; updated_by: string | null; updated_at: string }
```

## order_payment_movements

```ts
{ id: string; order_id: string; method: PaymentMethodCode; amount: number; kind: string; source: string; delivery_assignment_id: string | null; related_movement_id: string | null; idempotency_key: string; confirmed_by: string | null; confirmed_at: string; reason: string | null; created_at: string }
```



# Diccionario de datos — configuracion

Clasificación interna. Corte estático main 013e1c7 (19/12/2026). Las siguientes interfaces `Row` proceden del contrato TypeScript del cliente, no de una introspección de producción. `null` refleja nulabilidad declarada en ese contrato. No deducir PK, FK, índices, defaults, grants o RLS del tipo TypeScript; validar en migraciones vigentes antes de usar en código o autorizar consultas.

Fuente: [database.types.ts](../../../src/lib/supabase/database.types.ts). No se incluyen filas ni valores de configuración.

## business_config

```ts
{
          id: number; business_name: string; logo_url: string; logo_path: string | null; hero_description: string; whatsapp_number: string; facebook_url: string; instagram_url: string; whatsapp_url: string; transfer_alias: string;
          transfer_cvu: string; address: string; specialty: string; timezone: string; is_open: boolean; maintenance_mode: boolean;
          auto_schedule_enabled: boolean; auto_open_time: string; auto_close_time: string; closed_weekdays: number[]; daily_hours: Record<string, { open: string; close: string }>;
          store_latitude: number | null; store_longitude: number | null; delivery_base_fee: number;
          delivery_price_per_km: number; delivery_max_distance_km: number; delivery_rounding_value: number;
          created_at: string; updated_at: string;
        }
```

## payment_methods

```ts
{ id: string; name: string; code: PaymentMethodCode; active: boolean; display_order: number; created_at: string; updated_at: string }
```

## gallery_settings

```ts
{ id: number; enabled: boolean; updated_at: string }
```

## gallery_images

```ts
{ id: string; image_url: string; image_path: string; alt_text: string; display_order: number; created_at: string }
```

## delivery_route_cache

```ts
{ id: string; cache_key: string; provider: string; travel_mode: string; store_latitude: number; store_longitude: number; customer_latitude: number; customer_longitude: number; route_distance_km: number; route_duration_seconds: number | null; route_via: string | null; formatted_duration: string | null; expires_at: string; hit_count: number; last_used_at: string; created_at: string; updated_at: string }
```



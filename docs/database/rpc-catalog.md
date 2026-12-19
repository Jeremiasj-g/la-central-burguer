# Catálogo de RPC declarado

Clasificación interna. Inventario estático de tipos de `main` 013e1c7, no demuestra permisos de ejecución ni disponibilidad en entorno. No es OpenAPI ni permiso para invocar funciones. Las RPC de escritura están fuera del asistente. Verificar SQL y autorización de cada una antes de incorporarla a una herramienta.

Fuente: [database.types.ts](../../src/lib/supabase/database.types.ts).

```ts
    Functions: {
      admin_save_counter_sale: { Args: {payload:Json}; Returns: Json };
      admin_counter_sales_page: { Args: {p_search?:string;p_status?:string;p_payment?:string;p_mode?:string;p_sort?:string;p_desc?:boolean;p_page?:number};Returns:Json };
      admin_orders_page: { Args: { p_search?: string; p_status?: string; p_delivery?: string; p_sort?: string; p_desc?: boolean; p_page?: number }; Returns: Json };
      admin_save_pedidosya_sale: { Args: { payload: Json }; Returns: Json };
      my_customer_history_request: {Args:Record<PropertyKey,never>;Returns:Json};
      request_customer_history: {Args:Record<PropertyKey,never>;Returns:Json};
      cancel_customer_history_request: {Args:{p_id:string};Returns:boolean};
      verify_customer_history_code: {Args:{p_id:string;p_code:string};Returns:Json};
      admin_customer_history_requests: {Args:{p_status?:string;p_search?:string;p_page?:number};Returns:Json};
      admin_customer_history_action: {Args:{p_id:string;p_action:string;p_note?:string};Returns:Json};
      my_customer_account: {Args: Record<PropertyKey, never>; Returns: Json};
      save_my_customer_account: {Args:{new_name:string;new_phone:string;new_address:string};Returns:undefined};
      my_customer_orders: {Args:Record<PropertyKey, never>;Returns:Json};
      claim_my_customer_order: {Args:{claim_token:string};Returns:boolean};
      admin_customer_directory_page: {Args:{p_kind:string;p_search?:string;p_activity?:string;p_sort?:string;p_desc?:boolean;p_page?:number};Returns:Json};
      admin_customer_crm: {Args:{p_kind:string;p_id:string;p_status?:string;p_order_page?:number;p_order_sort?:string;p_order_desc?:boolean;p_product_page?:number;p_product_sort?:string;p_product_desc?:boolean};Returns:Json};
      admin_customer_directory: {Args:Record<PropertyKey, never>;Returns:Json};
      admin_create_customer: {Args:{new_name:string;new_phone:string;new_address:string};Returns:string};
      admin_delete_customer_without_orders: {Args:{target_id:string};Returns:undefined};
      admin_update_customer_directory: {Args:{kind:string;target_id:string;new_name:string;new_phone:string;new_address:string};Returns:undefined};
      admin_edit_order_items: { Args: { target_order_id: string; expected_updated_at: string; requested_items: Json }; Returns: Json };
      admin_set_order_payment_plan: { Args: { target_order_id: string; transfer_value: number; cash_value: number }; Returns: Json };
      admin_confirm_order_payment: { Args: { target_order_id: string; payment_method: PaymentMethodCode; payment_amount: number; request_key: string }; Returns: Json };
      admin_reverse_order_payment: { Args: { target_movement_id: string; correction_reason: string; request_key: string }; Returns: Json };
      admin_refund_order_payment: { Args: { target_movement_id: string; refund_reason: string; request_key: string }; Returns: Json };
      admin_payment_collections_summary: { Args: { from_ts?: string | null; to_ts?: string | null }; Returns: Json };
      create_public_order: { Args: { payload: Json }; Returns: Json };
      create_public_order_from_route: { Args: { payload: Json }; Returns: Json };
      create_public_order_with_payment_plan: { Args: { payload: Json }; Returns: Json };
      admin_create_mixed_counter_sale: { Args: { payload: Json }; Returns: Json };
      admin_save_catalog_product: { Args: { p_id: string | null; p_payload: Json; p_ingredient_ids?: string[] | null }; Returns: Json };
      sync_product_ingredients: { Args: { target_product_id: string; ingredient_rows?: Json }; Returns: undefined };
      admin_product_price_history: { Args: { p_product?: string | null; p_from?: string | null; p_to?: string | null; p_before?: string | null }; Returns: Json };
      admin_recipe_versions: { Args: { p_product: string; p_before?: string | null }; Returns: Json };
      admin_restore_recipe_version: { Args: { p_product: string; p_version: string; p_expected_current: string }; Returns: string };
      sync_product_recipe: { Args: { target_product_id: string; ingredient_rows?: Json; component_rows?: Json }; Returns: undefined };
      admin_backfill_product_recipe_costs: { Args: { target_product_id: string }; Returns: number };
      get_public_best_sellers: { Args: Record<PropertyKey, never>; Returns: { product_id: string; units_sold: number }[] };
      get_dashboard_stats: { Args: { days_back?: number }; Returns: Json };
      is_business_open: { Args: Record<PropertyKey, never>; Returns: boolean };
      calculate_delivery_quote: { Args: { customer_lat: number; customer_lng: number }; Returns: DeliveryQuoteRow[] };
      get_current_access_context: { Args: Record<PropertyKey, never>; Returns: Json };
      get_access_management_dashboard: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_create_role: { Args: { role_code: string; role_name: string; role_description?: string | null; permission_codes?: string[] }; Returns: string };
      admin_update_role: { Args: { role_uuid: string; role_code: string; role_name: string; role_description: string | null; role_active: boolean; permission_codes?: string[] }; Returns: undefined };
      admin_delete_role: { Args: { role_uuid: string }; Returns: undefined };
      get_delivery_admin_dashboard: { Args: Record<PropertyKey, never>; Returns: Json };
      get_delivery_driver_dashboard: { Args: Record<PropertyKey, never>; Returns: Json };
      get_delivery_driver_delivery_detail: { Args: { assignment_uuid: string }; Returns: Json };
      get_delivery_driver_route_metadata: { Args: { order_ids: string[] }; Returns: Json };
      admin_assign_delivery: { Args: { order_uuid: string; driver_uuid: string; note?: string | null; commission_percent_override?: number | null }; Returns: string };
      admin_cancel_delivery_assignment: { Args: { assignment_uuid: string; reason?: string | null }; Returns: undefined };
      admin_create_delivery_settlement: { Args: { driver_uuid: string; from_ts: string; to_ts: string; settlement_notes?: string | null }; Returns: string };
      admin_mark_delivery_settlement_paid: { Args: { settlement_uuid: string }; Returns: undefined };
      admin_cancel_delivery_settlement: { Args: { settlement_uuid: string }; Returns: undefined };
      admin_set_delivery_driver_rate: { Args: { target_driver_id: string; new_percent: number }; Returns: undefined };
      driver_advance_delivery: { Args: { assignment_uuid: string; next_status: DeliveryAssignmentStatus; note?: string | null }; Returns: Json };
      driver_reject_delivery: { Args: { assignment_uuid: string; reason?: string | null }; Returns: Json };
```

Los módulos que usan invocadores locales (por ejemplo personal y acceso) pueden tener funciones adicionales; revisar su servicio y migraciones; no asumir cobertura completa.

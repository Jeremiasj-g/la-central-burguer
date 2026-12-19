export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type IngredientType = 'proteina' | 'panificados' | 'lacteos' | 'verduras' | 'insumos' | 'bebidas' | 'otros';
export type IngredientUnit = 'kg' | 'gr' | 'unidad' | 'litro' | 'ml' | 'paquete';
export type OrderStatus = 'pendiente' | 'aceptado' | 'en_preparacion' | 'listo' | 'en_camino' | 'entregado' | 'cancelado';
export type DeliveryMethod = 'retiro_local' | 'delivery';
export type PaymentMethodCode = 'efectivo' | 'transferencia';
export type OrderPaymentMethodCode = PaymentMethodCode | 'pedidosya';
export type DeliveryVehicleType = 'moto' | 'auto' | 'bici' | 'otro';
export type DeliveryAssignmentStatus = 'assigned' | 'accepted' | 'picked_up' | 'in_transit' | 'rejected_by_customer' | 'delivered' | 'cancelled';
export type DeliverySettlementStatus = 'draft' | 'paid' | 'cancelled';

export interface DeliveryQuoteRow {
  distance_km: number;
  delivery_cost: number;
  is_within_range: boolean;
  maps_url: string;
}

type TableDefinition<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      assistant_conversations: TableDefinition<
        {id:string;owner_id:string;title:string;model:string|null;private_only:boolean;pinned:boolean;archived_at:string|null;created_at:string;updated_at:string},
        {id?:string;title:string;model?:string|null;pinned?:boolean;archived_at?:string|null},
        {title?:string;model?:string|null;pinned?:boolean;archived_at?:string|null}
      >;
      assistant_messages: TableDefinition<
        {id:string;conversation_id:string;position:number;role:'user'|'assistant';parts:Json;status:'pending'|'completed'|'interrupted'|'error';metadata:Json;knowledge_sources:Json|null;tool_invocations:Json|null;created_at:string;updated_at:string},
        {id?:string;conversation_id:string;position:number;role:'user'|'assistant';parts:Json;status?:'pending'|'completed'|'interrupted'|'error';metadata?:Json},
        {parts?:Json;status?:'pending'|'completed'|'interrupted'|'error';metadata?:Json}
      >;
      assistant_usage: TableDefinition<
        {message_id:string;model:string;input_tokens:number|null;output_tokens:number|null;duration_ms:number;status:'completed'|'interrupted'|'error';created_at:string},
        never,
        never
      >;
      staff_attendance: TableDefinition<
        { id:string; employee_id:string; work_date:string; attendance_kind:'present'|'absent'; approval_status:'pending'|'approved'; notes:string|null; rate_id:string|null; special_rate_id:string|null; amount_snapshot:number|null; approved_by:string|null; approved_at:string|null; created_at:string; updated_at:string },
        never,
        never
      >;
      customer_accounts: TableDefinition<
        {user_id:string;full_name:string;phone:string;address:string;created_at:string;updated_at:string},
        {user_id:string;full_name?:string;phone?:string;address?:string;created_at?:string;updated_at?:string},
        {full_name?:string;phone?:string;address?:string;updated_at?:string}
      >;
      customer_order_links: TableDefinition<
        {order_id:string;user_id:string;created_at:string},
        {order_id:string;user_id:string;created_at?:string},
        {user_id?:string;created_at?:string}
      >;
      customer_order_claims: TableDefinition<
        {order_id:string;token_hash:string;expires_at:string;claimed_at:string|null},
        {order_id:string;token_hash:string;expires_at:string;claimed_at?:string|null},
        {token_hash?:string;expires_at?:string;claimed_at?:string|null}
      >;
      profiles: TableDefinition<
        { id: string; full_name: string; phone: string | null; notes: string | null; active: boolean; archived_at: string | null; created_at: string; updated_at: string },
        { id: string; full_name?: string; phone?: string | null; notes?: string | null; active?: boolean; archived_at?: string | null; created_at?: string; updated_at?: string },
        { full_name?: string; phone?: string | null; notes?: string | null; active?: boolean; archived_at?: string | null; updated_at?: string }
      >;
      roles: TableDefinition<
        { id: string; code: string; name: string; description: string | null; is_system: boolean; active: boolean; created_by: string | null; created_at: string; updated_at: string },
        { id?: string; code: string; name: string; description?: string | null; is_system?: boolean; active?: boolean; created_by?: string | null; created_at?: string; updated_at?: string },
        { code?: string; name?: string; description?: string | null; is_system?: boolean; active?: boolean; created_by?: string | null; updated_at?: string }
      >;
      permissions: TableDefinition<
        { id: string; code: string; name: string; module: string; description: string | null; is_system: boolean; active: boolean; created_at: string },
        { id?: string; code: string; name: string; module: string; description?: string | null; is_system?: boolean; active?: boolean; created_at?: string },
        { code?: string; name?: string; module?: string; description?: string | null; is_system?: boolean; active?: boolean }
      >;
      role_permissions: TableDefinition<
        { role_id: string; permission_id: string; assigned_at: string },
        { role_id: string; permission_id: string; assigned_at?: string },
        { role_id?: string; permission_id?: string; assigned_at?: string }
      >;
      user_roles: TableDefinition<
        { user_id: string; role_id: string; assigned_by: string | null; assigned_at: string },
        { user_id: string; role_id: string; assigned_by?: string | null; assigned_at?: string },
        { user_id?: string; role_id?: string; assigned_by?: string | null; assigned_at?: string }
      >;
      gallery_settings: TableDefinition<
        { id: number; enabled: boolean; updated_at: string },
        { id?: number; enabled?: boolean; updated_at?: string },
        { enabled?: boolean; updated_at?: string }
      >;
      gallery_images: TableDefinition<
        { id: string; image_url: string; image_path: string; alt_text: string; display_order: number; created_at: string },
        { id?: string; image_url: string; image_path: string; alt_text?: string; display_order?: number; created_at?: string },
        { image_url?: string; image_path?: string; alt_text?: string; display_order?: number }
      >;
      business_config: TableDefinition<
        {
          id: number; business_name: string; logo_url: string; logo_path: string | null; hero_description: string; whatsapp_number: string; facebook_url: string; instagram_url: string; whatsapp_url: string; transfer_alias: string;
          transfer_cvu: string; address: string; specialty: string; timezone: string; is_open: boolean; maintenance_mode: boolean;
          auto_schedule_enabled: boolean; auto_open_time: string; auto_close_time: string; closed_weekdays: number[]; daily_hours: Record<string, { open: string; close: string }>;
          store_latitude: number | null; store_longitude: number | null; delivery_base_fee: number;
          delivery_price_per_km: number; delivery_max_distance_km: number; delivery_rounding_value: number;
          created_at: string; updated_at: string;
        },
        {
          id?: number; business_name: string; logo_url?: string; logo_path?: string | null; hero_description?: string; whatsapp_number: string; facebook_url?: string; instagram_url?: string; whatsapp_url?: string; transfer_alias?: string;
          transfer_cvu?: string; address?: string; specialty?: string; timezone?: string; is_open?: boolean; maintenance_mode?: boolean;
          auto_schedule_enabled?: boolean; auto_open_time?: string; auto_close_time?: string; closed_weekdays?: number[]; daily_hours?: Record<string, { open: string; close: string }>;
          store_latitude?: number | null; store_longitude?: number | null; delivery_base_fee?: number;
          delivery_price_per_km?: number; delivery_max_distance_km?: number; delivery_rounding_value?: number;
          created_at?: string; updated_at?: string;
        },
        {
          business_name?: string; logo_url?: string; logo_path?: string | null; hero_description?: string; whatsapp_number?: string; facebook_url?: string; instagram_url?: string; whatsapp_url?: string; transfer_alias?: string;
          transfer_cvu?: string; address?: string; specialty?: string; timezone?: string; is_open?: boolean; maintenance_mode?: boolean;
          auto_schedule_enabled?: boolean; auto_open_time?: string; auto_close_time?: string; closed_weekdays?: number[]; daily_hours?: Record<string, { open: string; close: string }>;
          store_latitude?: number | null; store_longitude?: number | null; delivery_base_fee?: number;
          delivery_price_per_km?: number; delivery_max_distance_km?: number; delivery_rounding_value?: number;
          updated_at?: string;
        }
      >;
      delivery_route_cache: TableDefinition<
        { id: string; cache_key: string; provider: string; travel_mode: string; store_latitude: number; store_longitude: number; customer_latitude: number; customer_longitude: number; route_distance_km: number; route_duration_seconds: number | null; route_via: string | null; formatted_duration: string | null; expires_at: string; hit_count: number; last_used_at: string; created_at: string; updated_at: string },
        { id?: string; cache_key: string; provider: string; travel_mode: string; store_latitude: number; store_longitude: number; customer_latitude: number; customer_longitude: number; route_distance_km: number; route_duration_seconds?: number | null; route_via?: string | null; formatted_duration?: string | null; expires_at: string; hit_count?: number; last_used_at?: string; created_at?: string; updated_at?: string },
        { cache_key?: string; provider?: string; travel_mode?: string; store_latitude?: number; store_longitude?: number; customer_latitude?: number; customer_longitude?: number; route_distance_km?: number; route_duration_seconds?: number | null; route_via?: string | null; formatted_duration?: string | null; expires_at?: string; hit_count?: number; last_used_at?: string; updated_at?: string }
      >;
      order_payment_plans: TableDefinition<
        { order_id: string; transfer_amount: number; cash_amount: number; updated_by: string | null; updated_at: string },
        { order_id: string; transfer_amount?: number; cash_amount?: number; updated_by?: string | null; updated_at?: string },
        { transfer_amount?: number; cash_amount?: number; updated_by?: string | null; updated_at?: string }
      >;
      order_payment_movements: TableDefinition<
        { id: string; order_id: string; method: PaymentMethodCode; amount: number; kind: string; source: string; delivery_assignment_id: string | null; related_movement_id: string | null; idempotency_key: string; confirmed_by: string | null; confirmed_at: string; reason: string | null; created_at: string },
        { id?: string; order_id: string; method: PaymentMethodCode; amount: number; kind?: string; source: string; delivery_assignment_id?: string | null; related_movement_id?: string | null; idempotency_key: string; confirmed_by?: string | null; confirmed_at?: string; reason?: string | null; created_at?: string },
        { method?: PaymentMethodCode; amount?: number; kind?: string; source?: string; delivery_assignment_id?: string | null; related_movement_id?: string | null; confirmed_by?: string | null; confirmed_at?: string; reason?: string | null }
      >;
      payment_methods: TableDefinition<
        { id: string; name: string; code: PaymentMethodCode; active: boolean; display_order: number; created_at: string; updated_at: string },
        { id?: string; name: string; code: PaymentMethodCode; active?: boolean; display_order?: number; created_at?: string; updated_at?: string },
        { name?: string; code?: PaymentMethodCode; active?: boolean; display_order?: number; updated_at?: string }
      >;
      category_discount_campaigns: TableDefinition<
        { id: string; title: string; category_ids: string[]; product_id: string | null; product_ids: string[]; discount_percent: number | null; mode: 'percentage' | 'fixed_price'; fixed_price: number | null; starts_on: string; ends_on: string; enabled: boolean; created_at: string; updated_at: string },
        { id?: string; title: string; category_ids: string[]; product_id?: string | null; product_ids?: string[]; discount_percent: number | null; mode?: 'percentage' | 'fixed_price'; fixed_price?: number | null; starts_on: string; ends_on: string; enabled?: boolean; created_at?: string; updated_at?: string },
        { title?: string; category_ids?: string[]; product_id?: string | null; product_ids?: string[]; discount_percent?: number | null; mode?: 'percentage' | 'fixed_price'; fixed_price?: number | null; starts_on?: string; ends_on?: string; enabled?: boolean; updated_at?: string }
      >;
      categories: TableDefinition<
        { id: string; name: string; slug: string; description: string | null; icon_name: string | null; image_url: string | null; display_order: number; active: boolean; deleted_at: string | null; created_at: string; updated_at: string },
        { id?: string; name: string; slug?: string; description?: string | null; icon_name?: string | null; image_url?: string | null; display_order?: number; active?: boolean; deleted_at?: string | null; created_at?: string; updated_at?: string },
        { name?: string; slug?: string; description?: string | null; icon_name?: string | null; image_url?: string | null; display_order?: number; active?: boolean; deleted_at?: string | null; updated_at?: string }
      >;
      ingredients: TableDefinition<
        { id: string; name: string; type: IngredientType; unit: IngredientUnit; unit_cost: number; supplier: string | null; active: boolean; last_updated_at: string; deleted_at: string | null; created_at: string; updated_at: string },
        { id?: string; name: string; type?: IngredientType; unit?: IngredientUnit; unit_cost?: number; supplier?: string | null; active?: boolean; last_updated_at?: string; deleted_at?: string | null; created_at?: string; updated_at?: string },
        { name?: string; type?: IngredientType; unit?: IngredientUnit; unit_cost?: number; supplier?: string | null; active?: boolean; last_updated_at?: string; deleted_at?: string | null; updated_at?: string }
      >;
      ingredient_cost_history: TableDefinition<
        { id: number; ingredient_id: string; ingredient_name: string; supplier: string | null; previous_unit_cost: number | null; new_unit_cost: number; previous_unit: IngredientUnit | null; unit: IngredientUnit; change_type: 'baseline' | 'initial' | 'updated'; changed_by: string | null; recorded_at: string },
        { id?: never; ingredient_id: string; ingredient_name: string; supplier?: string | null; previous_unit_cost?: number | null; new_unit_cost: number; previous_unit?: IngredientUnit | null; unit: IngredientUnit; change_type: 'baseline' | 'initial' | 'updated'; changed_by?: string | null; recorded_at?: string },
        { ingredient_name?: string; supplier?: string | null; previous_unit_cost?: number | null; new_unit_cost?: number; previous_unit?: IngredientUnit | null; unit?: IngredientUnit; change_type?: 'baseline' | 'initial' | 'updated'; changed_by?: string | null; recorded_at?: string }
      >;
      products: TableDefinition<
        { id: string; category_id: string; name: string; slug: string; description: string; image_url: string; image_path: string | null; current_price: number; active: boolean; available: boolean; featured: boolean; is_promotion: boolean; display_order: number; deleted_at: string | null; created_at: string; updated_at: string },
        { id?: string; category_id: string; name: string; slug?: string; description?: string; image_url?: string; image_path?: string | null; current_price: number; active?: boolean; available?: boolean; featured?: boolean; is_promotion?: boolean; display_order?: number; deleted_at?: string | null; created_at?: string; updated_at?: string },
        { category_id?: string; name?: string; slug?: string; description?: string; image_url?: string; image_path?: string | null; current_price?: number; active?: boolean; available?: boolean; featured?: boolean; is_promotion?: boolean; display_order?: number; deleted_at?: string | null; updated_at?: string }
      >;
      product_ingredients: TableDefinition<
        { id: string; product_id: string; ingredient_id: string; quantity: number | null; unit: IngredientUnit | null; display_order: number; created_at: string; updated_at: string },
        { id?: string; product_id: string; ingredient_id: string; quantity?: number | null; unit?: IngredientUnit | null; display_order?: number; created_at?: string; updated_at?: string },
        { quantity?: number | null; unit?: IngredientUnit | null; display_order?: number; updated_at?: string }
      >;
      product_recipe_components: TableDefinition<
        { id: string; product_id: string; component_product_id: string; quantity: number; display_order: number; created_at: string; updated_at: string },
        { id?: string; product_id: string; component_product_id: string; quantity: number; display_order?: number; created_at?: string; updated_at?: string },
        { component_product_id?: string; quantity?: number; display_order?: number; updated_at?: string }
      >;
      customers: TableDefinition<
        { id: string; full_name: string; phone: string; normalized_phone: string; email: string | null; default_address: string | null; default_latitude: number | null; default_longitude: number | null; order_count: number; last_order_at: string | null; created_at: string; updated_at: string },
        { id?: string; full_name: string; phone: string; normalized_phone: string; email?: string | null; default_address?: string | null; default_latitude?: number | null; default_longitude?: number | null; order_count?: number; last_order_at?: string | null; created_at?: string; updated_at?: string },
        { full_name?: string; phone?: string; normalized_phone?: string; email?: string | null; default_address?: string | null; default_latitude?: number | null; default_longitude?: number | null; order_count?: number; last_order_at?: string | null; updated_at?: string }
      >;
      orders: TableDefinition<
        { id: string; order_code: string; customer_id: string | null; customer_name: string; customer_phone: string; customer_email: string | null; delivery_method: DeliveryMethod; address: string | null; customer_latitude: number | null; customer_longitude: number | null; delivery_distance_km: number | null; delivery_route_distance_km: number | null; delivery_straight_distance_km: number | null; delivery_route_duration_seconds: number | null; delivery_route_provider: string | null; delivery_travel_mode: string | null; delivery_route_via: string | null; delivery_route_quoted_at: string | null; delivery_maps_url: string | null; payment_method: OrderPaymentMethodCode; payment_preference: string | null; subtotal: number; delivery_cost: number; total: number; status: OrderStatus; notes: string | null; source: string; accepted_at: string | null; cancelled_at: string | null; created_at: string; updated_at: string },
        { id?: string; order_code?: string; customer_id?: string | null; customer_name: string; customer_phone: string; customer_email?: string | null; delivery_method: DeliveryMethod; address?: string | null; customer_latitude?: number | null; customer_longitude?: number | null; delivery_distance_km?: number | null; delivery_route_distance_km?: number | null; delivery_straight_distance_km?: number | null; delivery_route_duration_seconds?: number | null; delivery_route_provider?: string | null; delivery_travel_mode?: string | null; delivery_route_via?: string | null; delivery_route_quoted_at?: string | null; delivery_maps_url?: string | null; payment_method: OrderPaymentMethodCode; payment_preference?: string | null; subtotal: number; delivery_cost?: number; status?: OrderStatus; notes?: string | null; source?: string; accepted_at?: string | null; cancelled_at?: string | null; created_at?: string; updated_at?: string },
        { customer_id?: string | null; customer_name?: string; customer_phone?: string; customer_email?: string | null; delivery_method?: DeliveryMethod; address?: string | null; customer_latitude?: number | null; customer_longitude?: number | null; delivery_distance_km?: number | null; delivery_route_distance_km?: number | null; delivery_straight_distance_km?: number | null; delivery_route_duration_seconds?: number | null; delivery_route_provider?: string | null; delivery_travel_mode?: string | null; delivery_route_via?: string | null; delivery_route_quoted_at?: string | null; delivery_maps_url?: string | null; payment_method?: OrderPaymentMethodCode; payment_preference?: string | null; subtotal?: number; delivery_cost?: number; status?: OrderStatus; notes?: string | null; accepted_at?: string | null; cancelled_at?: string | null; updated_at?: string }
      >;
      order_items: TableDefinition<
        { id: string; order_id: string; product_id: string | null; category_id: string | null; product_name: string; category_name: string | null; image_url: string | null; is_promotion: boolean; quantity: number; unit_price: number; total: number; note: string | null; discount_campaign_id: string | null; discount_campaign_title: string | null; discount_percent: number | null; original_unit_price: number | null; unit_cost_snapshot: number | null; total_cost_snapshot: number | null; cost_snapshot_status: 'complete' | 'missing' | null; cost_snapshot_source: 'order_insert' | 'order_edit' | 'backfill_current' | 'backfill_client_confirmed' | null; cost_snapshot_at: string | null; created_at: string },
        { id?: string; order_id: string; product_id?: string | null; category_id?: string | null; product_name: string; category_name?: string | null; image_url?: string | null; is_promotion?: boolean; quantity: number; unit_price: number; note?: string | null; discount_campaign_id?: string | null; discount_campaign_title?: string | null; discount_percent?: number | null; original_unit_price?: number | null; created_at?: string },
        { product_id?: string | null; category_id?: string | null; product_name?: string; category_name?: string | null; image_url?: string | null; is_promotion?: boolean; quantity?: number; unit_price?: number; note?: string | null; discount_campaign_id?: string | null; discount_campaign_title?: string | null; discount_percent?: number | null; original_unit_price?: number | null }
      >;
      order_status_history: TableDefinition<
        { id: string; order_id: string; status: OrderStatus; description: string; changed_by: string | null; created_at: string },
        { id?: string; order_id: string; status: OrderStatus; description: string; changed_by?: string | null; created_at?: string },
        { status?: OrderStatus; description?: string; changed_by?: string | null }
      >;
      order_notification_reads: TableDefinition<
        { admin_id: string; order_id: string; read_at: string },
        { admin_id: string; order_id: string; read_at?: string },
        { read_at?: string }
      >;
      audit_logs: TableDefinition<
        { id: number; actor_id: string | null; table_name: string; record_id: string | null; action: string; old_data: Json | null; new_data: Json | null; created_at: string },
        { id?: never; actor_id?: string | null; table_name: string; record_id?: string | null; action: string; old_data?: Json | null; new_data?: Json | null; created_at?: string },
        { actor_id?: string | null; table_name?: string; record_id?: string | null; action?: string; old_data?: Json | null; new_data?: Json | null }
      >;
      delivery_drivers: TableDefinition<
        { profile_id: string; vehicle_type: DeliveryVehicleType; active: boolean; started_at: string; notes: string | null; created_at: string; updated_at: string },
        { profile_id: string; vehicle_type?: DeliveryVehicleType; active?: boolean; started_at?: string; notes?: string | null; created_at?: string; updated_at?: string },
        { vehicle_type?: DeliveryVehicleType; active?: boolean; started_at?: string; notes?: string | null; updated_at?: string }
      >;
      delivery_driver_rates: TableDefinition<
        { id: string; driver_id: string; commission_percent: number; valid_from: string; valid_to: string | null; created_by: string | null; created_at: string },
        { id?: string; driver_id: string; commission_percent: number; valid_from?: string; valid_to?: string | null; created_by?: string | null; created_at?: string },
        { commission_percent?: number; valid_from?: string; valid_to?: string | null; created_by?: string | null }
      >;
      delivery_assignments: TableDefinition<
        { id: string; order_id: string; rate_id: string; status: DeliveryAssignmentStatus; assigned_by: string | null; assigned_at: string; accepted_at: string | null; picked_up_at: string | null; in_transit_at: string | null; delivered_at: string | null; cancelled_at: string | null; cancellation_reason: string | null; rejected_at: string | null; rejection_reason: string | null; created_at: string; updated_at: string },
        { id?: string; order_id: string; rate_id: string; status?: DeliveryAssignmentStatus; assigned_by?: string | null; assigned_at?: string; accepted_at?: string | null; picked_up_at?: string | null; in_transit_at?: string | null; delivered_at?: string | null; cancelled_at?: string | null; cancellation_reason?: string | null; rejected_at?: string | null; rejection_reason?: string | null; created_at?: string; updated_at?: string },
        { status?: DeliveryAssignmentStatus; assigned_by?: string | null; accepted_at?: string | null; picked_up_at?: string | null; in_transit_at?: string | null; delivered_at?: string | null; cancelled_at?: string | null; cancellation_reason?: string | null; rejected_at?: string | null; rejection_reason?: string | null; updated_at?: string }
      >;
      delivery_assignment_compensation: TableDefinition<
        { assignment_id: string; delivery_fee_snapshot: number; commission_percent_override: number | null; created_at: string },
        { assignment_id: string; delivery_fee_snapshot: number; commission_percent_override?: number | null; created_at?: string },
        { delivery_fee_snapshot?: number; commission_percent_override?: number | null }
      >;
      delivery_assignment_events: TableDefinition<
        { id: number; assignment_id: string; status: DeliveryAssignmentStatus; actor_id: string | null; note: string | null; created_at: string },
        { id?: never; assignment_id: string; status: DeliveryAssignmentStatus; actor_id?: string | null; note?: string | null; created_at?: string },
        { status?: DeliveryAssignmentStatus; actor_id?: string | null; note?: string | null }
      >;
      delivery_settlements: TableDefinition<
        { id: string; driver_id: string; period_from: string; period_to: string; status: DeliverySettlementStatus; notes: string | null; created_by: string | null; paid_by: string | null; paid_at: string | null; created_at: string; updated_at: string },
        { id?: string; driver_id: string; period_from: string; period_to: string; status?: DeliverySettlementStatus; notes?: string | null; created_by?: string | null; paid_by?: string | null; paid_at?: string | null; created_at?: string; updated_at?: string },
        { period_from?: string; period_to?: string; status?: DeliverySettlementStatus; notes?: string | null; paid_by?: string | null; paid_at?: string | null; updated_at?: string }
      >;
      delivery_settlement_items: TableDefinition<
        { settlement_id: string; assignment_id: string; created_at: string },
        { settlement_id: string; assignment_id: string; created_at?: string },
        { settlement_id?: string; assignment_id?: string }
      >;
    };
    Views: {
      sales_ledger: {
        Row: { id: string; order_code: string; customer_name: string; customer_phone: string; delivery_method: DeliveryMethod; payment_method: OrderPaymentMethodCode; subtotal: number; delivery_cost: number; total: number; status: OrderStatus; created_at: string; updated_at: string };
        Relationships: [];
      };
    };
    Functions: {
      assistant_list_conversations: { Args: {p_owner_id:string;p_query?:string;p_after_pinned?:boolean|null;p_after_updated_at?:string|null;p_after_id?:string|null}; Returns: {id:string;title:string;updated_at:string;pinned:boolean;archived_at:string|null}[] };
      assistant_list_history: { Args: {p_owner_id:string;p_query?:string;p_after_pinned?:boolean|null;p_after_updated_at?:string|null;p_after_id?:string|null;p_archived?:boolean}; Returns: {id:string;title:string;updated_at:string;pinned:boolean;archived_at:string|null}[] };
      assistant_manage_conversation: { Args: {p_owner_id:string;p_conversation_id:string;p_action:'pin'|'unpin'|'archive'|'restore'|'rename'|'delete';p_title?:string|null}; Returns:boolean };
      assistant_private_metrics: { Args:{p_kind:string;p_from:string;p_to:string;p_metric:string|null;p_limit:number|null}; Returns:Json };
      assistant_finish_turn_tools: { Args: {p_owner_id:string;p_conversation_id:string;p_assistant_message_id:string;p_answer:string;p_status:'completed'|'interrupted'|'error';p_error:string|null;p_diagnostics:Json;p_sources:Json;p_tool_invocations:Json}; Returns:boolean };
      assistant_finish_business_turn: { Args: {p_owner_id:string;p_conversation_id:string;p_assistant_message_id:string;p_answer:string;p_status:'completed'|'interrupted'|'error';p_error:string|null;p_diagnostics:Json;p_tool_invocations:Json}; Returns:boolean };
      assistant_finish_synthetic_agent_turn: { Args: {p_owner_id:string;p_conversation_id:string;p_assistant_message_id:string;p_answer:string;p_status:'completed'|'interrupted'|'error';p_error:string|null;p_diagnostics:Json;p_sources:Json;p_tool_invocations:Json}; Returns:boolean };
      assistant_finish_turn_knowledge: { Args: {p_owner_id:string;p_conversation_id:string;p_assistant_message_id:string;p_answer:string;p_status:'completed'|'interrupted'|'error';p_error:string|null;p_diagnostics:Json;p_sources:Json}; Returns:boolean };
      assistant_finish_turn_usage: { Args: {p_owner_id:string;p_conversation_id:string;p_assistant_message_id:string;p_answer:string;p_status:'completed'|'interrupted'|'error';p_error:string|null;p_diagnostics:Json}; Returns:boolean };
      assistant_begin_turn_routed: { Args: {p_owner_id:string;p_conversation_id:string;p_user_message_id:string;p_assistant_message_id:string;p_expected_tail:string|null;p_position:number;p_question:string;p_private:boolean}; Returns:Json };
      assistant_finish_private_turn: { Args: {p_owner_id:string;p_conversation_id:string;p_assistant_message_id:string;p_answer:string;p_status:string;p_error:string|null}; Returns:boolean };
      assistant_begin_turn: { Args: {p_owner_id:string;p_conversation_id:string;p_user_message_id:string;p_assistant_message_id:string;p_expected_tail:string|null;p_position:number;p_question:string}; Returns: Json };
      assistant_finish_turn_diagnostic: { Args: {p_owner_id:string;p_conversation_id:string;p_assistant_message_id:string;p_answer:string;p_status:'completed'|'interrupted'|'error';p_error:string|null;p_diagnostics:Json}; Returns: boolean };
      assistant_finish_turn: { Args: {p_owner_id:string;p_conversation_id:string;p_assistant_message_id:string;p_answer:string;p_status:'completed'|'interrupted'|'error';p_error:string|null}; Returns: boolean };
      assistant_save_turn: { Args: {p_owner_id:string;p_conversation_id:string;p_user_message_id:string;p_assistant_message_id:string;p_expected_tail:string|null;p_position:number;p_question:string;p_answer:string;p_status:'completed'|'interrupted'|'error';p_error:string|null}; Returns: Json };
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
    };
    Enums: {
      ingredient_type: IngredientType;
      ingredient_unit: IngredientUnit;
      order_status: OrderStatus;
      delivery_method: DeliveryMethod;
      payment_method_code: PaymentMethodCode;
      delivery_vehicle_type: DeliveryVehicleType;
      delivery_assignment_status: DeliveryAssignmentStatus;
      delivery_settlement_status: DeliverySettlementStatus;
    };
    CompositeTypes: Record<PropertyKey, never>;
  };
}

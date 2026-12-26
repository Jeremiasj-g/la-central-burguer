-- Allow a separately identified source for historical audit-based cost reconstruction.
alter table public.order_items drop constraint order_items_cost_snapshot_source_check,
 add constraint order_items_cost_snapshot_source_check check (
 cost_snapshot_source is null or cost_snapshot_source in ('order_insert','order_edit','backfill_current','backfill_client_confirmed','backfill_historical_audit')
 );
import { requireSupabaseConfigured } from '@/lib/config/env';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

export interface PriceHistoryEvent {
  id: string;
  productId: string;
  productName: string;
  previousPrice: number | null;
  newPrice: number;
  recordedAt: string;
  actorName: string | null;
  kind: 'insert' | 'update';
}
export interface PriceHistoryFilters { productId: string; from: string; to: string }
export async function getProductPriceHistory(filters: PriceHistoryFilters, before: string | null): Promise<PriceHistoryEvent[]> {
  requireSupabaseConfigured('consultar historial de precios');
  const { data, error } = await getSupabaseBrowserClient().rpc('admin_product_price_history', {
    p_product: filters.productId==='all'?null:filters.productId,
    p_from: filters.from||null, p_to: filters.to||null, p_before: before,
  });
  if (error) throw new Error(error.message);
  return (data??[]) as unknown as PriceHistoryEvent[];
}

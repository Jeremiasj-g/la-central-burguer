export type DiscountMode = 'percentage' | 'fixed_price';
export interface CategoryDiscountCampaign {
  id: string;
  title: string;
  category_ids: string[];
  product_id: string | null;
  product_ids: string[];
  discount_percent: number | null;
  mode?: DiscountMode;
  fixed_price?: number | null;
  starts_on: string;
  ends_on: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export type CategoryDiscountInput = Pick<
  CategoryDiscountCampaign,
  'title' | 'category_ids' | 'product_id' | 'product_ids' | 'discount_percent' | 'mode' | 'fixed_price' | 'starts_on' | 'ends_on' | 'enabled'
>;

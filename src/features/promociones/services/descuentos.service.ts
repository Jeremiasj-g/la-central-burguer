import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { requireSupabaseConfigured } from '@/lib/config/env';
import type { CategoryDiscountCampaign, CategoryDiscountInput } from '../types/descuento.types';

import { validateCampaign } from '../utils/descuentos.utils';

const table = () => getSupabaseBrowserClient().from('category_discount_campaigns');

export async function getCategoryDiscounts(): Promise<CategoryDiscountCampaign[]> {
  requireSupabaseConfigured('consultar las campañas de descuento');
  const { data, error } = await table().select('*').order('starts_on', { ascending: false }).order('id', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as CategoryDiscountCampaign[];
}

export async function saveCategoryDiscount(input: CategoryDiscountInput,id?:string,expectedUpdatedAt?:string):Promise<void>{
 requireSupabaseConfigured('guardar la campaña');
 const issue=validateCampaign(input);if(issue)throw new Error(issue);
 const payload={...input,mode:input.mode??'percentage',discount_percent:input.mode==='fixed_price'?null:input.discount_percent,fixed_price:input.mode==='fixed_price'?input.fixed_price:null,title:input.title.trim(),product_id:input.product_id||null,product_ids:[...new Set(input.product_ids??[])],category_ids:[...new Set(input.category_ids)],updated_at:new Date().toISOString()};
 if(!id){const {error}=await table().insert(payload);if(error)throw new Error(error.message);return;}
 let query=table().update(payload).eq('id',id);
 if(expectedUpdatedAt)query=query.eq('updated_at',expectedUpdatedAt);
 const {data,error}=await query.select('id').maybeSingle();
 if(error)throw new Error(error.message);
 if(!data)throw new Error('La campaña cambió o fue eliminada. Cerrá la edición y volvé a abrirla para revisar los datos.');
}
export async function setCategoryDiscountEnabled(id:string,enabled:boolean,expectedUpdatedAt?:string):Promise<void>{
 let query=table().update({enabled,updated_at:new Date().toISOString()}).eq('id',id);
 if(expectedUpdatedAt)query=query.eq('updated_at',expectedUpdatedAt);
 const {data,error}=await query.select('id').maybeSingle();
 if(error)throw new Error(error.message);
 if(!data)throw new Error('La campaña cambió o ya no existe. Actualizá el listado.');
}
export async function removeCategoryDiscount(id:string,expectedUpdatedAt?:string):Promise<void>{
 let query=table().delete().eq('id',id);
 if(expectedUpdatedAt)query=query.eq('updated_at',expectedUpdatedAt);
 const {data,error}=await query.select('id').maybeSingle();
 if(error)throw new Error(error.message);
 if(!data)throw new Error('La campaña cambió o ya no existe. Actualizá el listado.');
}

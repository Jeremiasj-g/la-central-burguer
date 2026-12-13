import type {
  CreateIngredientInput,
  Ingredient,
  IngredientFilters,
  IngredientRow,
  UpdateIngredientInput,
} from '../types/ingrediente.types';
import { validateIngredient,normalizeIngredientText } from '../utils/ingredient-admin.utils';
import { mapIngredientRowToIngredient } from '../mappers/ingrediente.mapper';
import { isSupabaseConfigured, requireSupabaseConfigured } from '@/lib/config/env';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { createSharedRealtimeSubscription } from '@/lib/supabase/realtime-subscription';

export async function getIngredientes(filters: IngredientFilters = {}): Promise<Ingredient[]> {
  requireSupabaseConfigured('consultar los ingredientes');

  let query = getSupabaseBrowserClient()
    .from('ingredients')
    .select('*')
    .is('deleted_at', null)
    .order('name');

  if (filters.type && filters.type !== 'all') query = query.eq('type', filters.type);
  if (filters.active === 'active') query = query.eq('active', true);
  if (filters.active === 'inactive') query = query.eq('active', false);

  const { data, error } = await query;
  if (error) throw ingredientError(error);

  const term=normalizeIngredientText(filters.search??'');return ((data ?? []) as IngredientRow[]).map(mapIngredientRowToIngredient).filter(i=>normalizeIngredientText(i.name+' '+(i.supplier??'')).includes(term));
}

function ingredientError(error:{code?:string;message:string}){if(error.code==='23505')return new Error('Ya existe un ingrediente con ese nombre.');if(error.message.includes('ingredients_valid_name'))return new Error('Ingresá un nombre de al menos dos caracteres.');if(error.message.includes('ingredients_finite_cost')||error.code==='22003')return new Error('Ingresá un costo válido dentro del rango permitido.');return new Error(error.message);}
export async function createIngrediente(input: CreateIngredientInput): Promise<Ingredient> {
  requireSupabaseConfigured('crear ingredientes');const issue=validateIngredient(input,true);if(issue)throw new Error(issue);

  const { data, error } = await getSupabaseBrowserClient()
    .from('ingredients')
    .insert({
      name: input.name.trim(),
      type: input.type,
      unit: input.unit,
      unit_cost: input.unitCost,
      supplier: input.supplier?.trim().replace(/\s+/g,' ') || null,
      active: input.active ?? true,
    })
    .select('*')
    .single();

  if (error) throw ingredientError(error);
  return mapIngredientRowToIngredient(data as IngredientRow);
}

export async function updateIngrediente(input: UpdateIngredientInput): Promise<Ingredient> {
  requireSupabaseConfigured('editar ingredientes');const issue=validateIngredient(input);if(issue)throw new Error(issue);

  const payload = {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.unit !== undefined ? { unit: input.unit } : {}),
    ...(input.unitCost !== undefined ? { unit_cost: input.unitCost } : {}),
    ...(input.supplier !== undefined ? { supplier: input.supplier.trim().replace(/\s+/g,' ') || null } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
    last_updated_at: new Date().toISOString(),
  };

  const { data, error } = await getSupabaseBrowserClient()
    .from('ingredients')
    .update(payload)
    .eq('id', input.id).is('deleted_at',null)
    .select('*')
    .single();

  if (error) throw ingredientError(error);
  return mapIngredientRowToIngredient(data as IngredientRow);
}

export async function deleteIngrediente(id: string): Promise<void> {
  requireSupabaseConfigured('eliminar ingredientes');

  const { count, error: linkError } = await getSupabaseBrowserClient()
    .from('product_ingredients')
    .select('id', { count: 'exact', head: true })
    .eq('ingredient_id', id);

  if (linkError) throw new Error(linkError.message);
  if ((count ?? 0) > 0) {
    throw new Error(
      'El ingrediente está asociado a productos. Quitalo de esos productos o desactivalo.',
    );
  }

  const {data,error} = await getSupabaseBrowserClient()
    .from('ingredients')
    .update({ deleted_at: new Date().toISOString(), active: false })
    .eq('id', id).is('deleted_at',null).select('id').maybeSingle();

  if (error) throw ingredientError(error);
  if(!data)throw new Error('Ingrediente no encontrado.');
}

export async function toggleIngredienteActive(id: string): Promise<Ingredient> {
  const {data,error}=await getSupabaseBrowserClient().from('ingredients').select('active').eq('id',id).is('deleted_at',null).maybeSingle();if(error)throw ingredientError(error);if(!data)throw new Error('Ingrediente no encontrado');return updateIngrediente({id,active:!data.active});
}

const subscribeIngredientsRealtime = createSharedRealtimeSubscription(
  'catalog-ingredients',
  (channel, notifyListeners) =>
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'ingredients' },
      notifyListeners,
    ),
);

export function subscribeToIngredients(onChange: () => void) {
  if (!isSupabaseConfigured()) return () => undefined;
  return subscribeIngredientsRealtime(onChange);
}

import type {
  Category,
  CategoryFilters,
  CategoryRow,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '../types/categoria.types';
import { matchesCategory,validateCategoryName,validateCategoryOrder } from '../utils/category-admin.utils';
import { mapCategoryRowToCategory } from '../mappers/categoria.mapper';
import { isSupabaseConfigured, requireSupabaseConfigured } from '@/lib/config/env';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { createSharedRealtimeSubscription } from '@/lib/supabase/realtime-subscription';

export async function getCategorias(filters: CategoryFilters = {}): Promise<Category[]> {
  requireSupabaseConfigured('consultar las categorías');

  let query = getSupabaseBrowserClient()
    .from('categories')
    .select('*')
    .is('deleted_at', null)
    .order('display_order', { ascending: true }).order('name', { ascending: true }).order('id', { ascending: true });

  if (filters.active === 'active') query = query.eq('active', true);
  if (filters.active === 'inactive') query = query.eq('active', false);

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return ((data ?? []) as CategoryRow[]).map(mapCategoryRowToCategory).filter(c=>matchesCategory(c,filters.search??''));
}

function categoryError(error:{code?:string;message:string}){
 if(error.code==='23505')return new Error('Ya existe una categoría con ese nombre o identificador. Elegí otro nombre.');
 if(error.code==='23514'){
  if(error.message.includes('productos asociados'))return new Error('La categoría tiene productos asociados. Desactivala o mové sus productos antes de eliminarla.');
  if(error.message.includes('categories_valid_name'))return new Error('Ingresá un nombre válido de al menos dos caracteres.');
  if(error.message.includes('categories_valid_display_order'))return new Error('Ingresá un orden entero mayor o igual a 1.');
  return new Error('Revisá el nombre, el orden y los productos asociados antes de guardar.');
 }
 return new Error(error.message);
}
function validateInput(input:Partial<CreateCategoryInput>){
 const issue=(input.name===undefined?null:validateCategoryName(input.name))??(input.order===undefined?null:validateCategoryOrder(input.order));
 if(issue)throw new Error(issue);
}
export async function createCategoria(input: CreateCategoryInput): Promise<Category> {
  requireSupabaseConfigured('crear categorías');
  validateInput({...input,order:input.order??1});

  const { data, error } = await getSupabaseBrowserClient()
    .from('categories')
    .insert({
      name: input.name.trim(),
      description: input.description ?? null,
      icon_name: input.iconName ?? null,
      image_url: input.imageUrl ?? null,
      display_order: input.order ?? 1,
      active: input.active ?? true,
    })
    .select('*')
    .single();

  if (error) throw categoryError(error);
  return mapCategoryRowToCategory(data as CategoryRow);
}

export async function updateCategoria(input: UpdateCategoryInput): Promise<Category> {
  requireSupabaseConfigured('editar categorías');
  validateInput(input);

  const payload = {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.description !== undefined ? { description: input.description || null } : {}),
    ...(input.iconName !== undefined ? { icon_name: input.iconName || null } : {}),
    ...(input.imageUrl !== undefined ? { image_url: input.imageUrl || null } : {}),
    ...(input.order !== undefined ? { display_order: input.order } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
  };

  const { data, error } = await getSupabaseBrowserClient()
    .from('categories')
    .update(payload)
    .eq('id', input.id)
    .is('deleted_at',null)
    .select('*')
    .single();

  if (error) throw categoryError(error);
  return mapCategoryRowToCategory(data as CategoryRow);
}

export async function deleteCategoria(id: string): Promise<void> {
  requireSupabaseConfigured('eliminar categorías');

  const { count, error: productError } = await getSupabaseBrowserClient()
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', id)
    .is('deleted_at', null);

  if (productError) throw new Error(productError.message);
  if ((count ?? 0) > 0) {
    throw new Error(
      'La categoría tiene productos asociados. Desactivala o mové sus productos antes de eliminarla.',
    );
  }

  const { data,error } = await getSupabaseBrowserClient()
    .from('categories')
    .update({ deleted_at: new Date().toISOString(), active: false })
    .eq('id', id).is('deleted_at',null).select('id').maybeSingle();

  if (error) throw categoryError(error);
  if(!data)throw new Error('La categoría ya no existe o no está disponible.');
}

export async function toggleCategoriaActive(id: string): Promise<Category> {
  const {data,error}=await getSupabaseBrowserClient().from('categories').select('active').eq('id',id).is('deleted_at',null).maybeSingle();
  if(error)throw categoryError(error);
  if(!data)throw new Error('Categoría no encontrada');
  return updateCategoria({id,active:!data.active});
}

const subscribeCategoriesRealtime = createSharedRealtimeSubscription(
  'catalog-categories',
  (channel, notifyListeners) =>
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'categories' },
      notifyListeners,
    ),
);

export function subscribeToCategories(onChange: () => void) {
  if (!isSupabaseConfigured()) return () => undefined;
  return subscribeCategoriesRealtime(onChange);
}

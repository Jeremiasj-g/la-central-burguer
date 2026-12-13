import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { requireSupabaseConfigured } from '@/lib/config/env';
import type { IngredientUnit } from '@/features/ingredientes/types/ingrediente.types';

export interface RecipeVersion {
  id: string;
  recordedAt: string;
  actorName: string | null;
  kind: 'baseline' | 'edit' | 'restore';
  sourceVersionId: string | null;
  ingredients: { ingredientId: string; name: string; quantity: number | null; unit: IngredientUnit | null }[];
  components: { productId: string; name: string; quantity: number }[];
}
interface RecipeVersionPage {
  currentVersionId: string | null;
  versions: RecipeVersion[];
}
export async function getRecipeVersions(productId: string, before: string | null): Promise<RecipeVersionPage> {
  requireSupabaseConfigured('consultar el historial de recetas');
  const { data, error } = await getSupabaseBrowserClient().rpc('admin_recipe_versions', { p_product: productId, p_before: before });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('No se recibió el historial de recetas.');
  return data as unknown as RecipeVersionPage;
}
export async function restoreRecipeVersion(productId: string, versionId: string, expectedCurrent: string): Promise<string> {
  requireSupabaseConfigured('restaurar una receta');
  const { data, error } = await getSupabaseBrowserClient().rpc('admin_restore_recipe_version', {
    p_product: productId, p_version: versionId, p_expected_current: expectedCurrent,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('No se confirmó la restauración de la receta.');
  return data;
}

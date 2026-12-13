import type { Ingredient,IngredientUnit } from '@/features/ingredientes/types/ingrediente.types';
import type { Product } from '@/features/productos/types/producto.types';
import type { ProductRecipe, RecipeIngredient, RecipeProductComponent } from '../types/receta.types';

export type RecipeCostResult = { cost: number; complete: boolean };

export function quantityInBaseUnit(quantity: number, unit: RecipeIngredient['unit'], baseUnit: Ingredient['unit']): number | null {
  if (unit === baseUnit) return quantity;
  if (baseUnit === 'kg' && unit === 'gr') return quantity / 1000;
  if (baseUnit === 'gr' && unit === 'kg') return quantity * 1000;
  if (baseUnit === 'litro' && unit === 'ml') return quantity / 1000;
  if (baseUnit === 'ml' && unit === 'litro') return quantity * 1000;
  return null;
}

export function ingredientLineCost(row: RecipeIngredient, ingredient?: Ingredient): number | null {
  if (!ingredient || row.quantity <= 0 || !Number.isFinite(row.quantity) || !Number.isFinite(ingredient.unitCost) || ingredient.unitCost <= 0) return null;
  const normalized = quantityInBaseUnit(row.quantity, row.unit, ingredient.unit);
  const total=normalized===null?null:normalized*ingredient.unitCost;
  return total!==null&&Number.isFinite(total)&&total>0?total:null;
}

export function draftRecipeCost(
  ingredients: RecipeIngredient[],
  components: RecipeProductComponent[],
  ingredientById: Map<string, Ingredient>,
  knownCosts: Map<string, RecipeCostResult>,
): RecipeCostResult {
  if (ingredients.length + components.length === 0) return { cost: 0, complete: false };
  let total = 0;
  let complete = true;
  for (const row of ingredients) {
    const line = ingredientLineCost(row, ingredientById.get(row.ingredientId));
    if (line === null || line <= 0) complete = false;
    else total += line;
  }
  for (const component of components) {
    const cost = knownCosts.get(component.componentProductId);
    if (!Number.isFinite(component.quantity) || component.quantity <= 0 || !cost?.complete || cost.cost <= 0) {
      complete = false;
    } else total += component.quantity * cost.cost;
  }
  const rounded=Math.round((total+Number.EPSILON)*10000)/10000;
  return {cost:Number.isFinite(rounded)?rounded:0,complete:complete&&Number.isFinite(rounded)&&rounded>0};
}

/** Costo recursivo de recetas guardadas, con protección ante referencias circulares. */
export function buildProductRecipeCosts(
  products: Product[],
  recipes: Map<string, ProductRecipe>,
  ingredients: Map<string, Ingredient>,
): Map<string, RecipeCostResult> {
  const byId = new Map(products.map(product => [product.id, product]));
  const cache = new Map<string, RecipeCostResult>();
  const visit = (productId: string, path: Set<string>): RecipeCostResult => {
    if (!byId.has(productId) || path.has(productId) || path.size >= 20) return { cost: 0, complete: false };
    // A cached child result must not bypass the per-path depth/cycle checks.
    const recipe = recipes.get(productId);
    const ingredientRows = recipe?.ingredients ?? (byId.get(productId)?.ingredientIds ?? []).map(ingredientId => ({
      id: `${productId}-${ingredientId}`, productId, ingredientId, quantity: 0,
      unit: ingredients.get(ingredientId)?.unit ?? 'unidad' as const,
    }));
    const components = recipe?.components ?? [];
    const nextPath = new Set(path);
    nextPath.add(productId);
    const childCosts = new Map(components.map(row => [
      row.componentProductId,
      visit(row.componentProductId, nextPath),
    ]));
    const result = draftRecipeCost(ingredientRows, components, ingredients, childCosts);
    if(path.size===0)cache.set(productId,result);
    return result;
  };
  for (const product of products) visit(product.id, new Set());
  return cache;
}

/** Impide que el producto padre llegue a referenciarse indirectamente. */
export function wouldCreateRecipeCycle(
  parentId: string,
  candidateId: string,
  recipes: Map<string, ProductRecipe>,
): boolean {
  const explored = new Set<string>();
  const visit = (id: string): boolean => {
    if (id === parentId) return true;
    if (explored.has(id)) return false;
    explored.add(id);
    return (recipes.get(id)?.components ?? []).some(item => visit(item.componentProductId));
  };
  return visit(candidateId);
}

export function compatibleUnits(unit:IngredientUnit):IngredientUnit[]{
 if(unit==='kg'||unit==='gr')return ['kg','gr'];
 if(unit==='litro'||unit==='ml')return ['litro','ml'];
 return [unit];
}
export function convertRecipeQuantity(quantity:number,from:IngredientUnit,to:IngredientUnit){
 return quantityInBaseUnit(quantity,from,to);
}
export function normalizeRecipeSearch(text:string){return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
export function recipeFingerprint(ingredients:Pick<RecipeIngredient,'ingredientId'|'quantity'|'unit'>[],components:Pick<RecipeProductComponent,'componentProductId'|'quantity'>[]){
 return JSON.stringify({ingredients:ingredients.map(({ingredientId,quantity,unit})=>({ingredientId,quantity,unit})).sort((a,b)=>a.ingredientId.localeCompare(b.ingredientId)),components:components.map(({componentProductId,quantity})=>({componentProductId,quantity})).sort((a,b)=>a.componentProductId.localeCompare(b.componentProductId))});
}
export function validRecipeQuantity(n:number,decimals:3|4,allowPending=false){
 const scale=10**decimals;
 return Number.isFinite(n)&&(allowPending?n>=0:n>0)&&n<10**(12-decimals)&&Math.abs(n*scale-Math.round(n*scale))<0.001;
}
export function validateRecipeDraft(ingredients:RecipeIngredient[],components:RecipeProductComponent[],byId?:Map<string,Ingredient>){
 if(new Set(ingredients.map(r=>r.ingredientId)).size!==ingredients.length||new Set(components.map(r=>r.componentProductId)).size!==components.length)return 'No repitas ingredientes ni productos en la receta.';
 for(const row of ingredients){
  if(!validRecipeQuantity(row.quantity,4,true))return 'Ingresá cantidades de ingredientes no negativas, con hasta cuatro decimales.';
  const ing=byId?.get(row.ingredientId);
  if(byId&&(!ing||!compatibleUnits(ing.unit).includes(row.unit)))return 'Revisá la unidad de '+(ing?.name??'un ingrediente no disponible')+'.';
 }
 if(components.some(r=>!validRecipeQuantity(r.quantity,3)))return 'Ingresá cantidades de productos mayores que cero, con hasta tres decimales.';
 return null;
}

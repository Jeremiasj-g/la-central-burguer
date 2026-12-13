import { z } from 'zod';
import { INGREDIENT_TYPES,INGREDIENT_UNITS,MAX_INGREDIENT_COST } from '../utils/ingredient-admin.utils';
export const ingredienteSchema=z.object({name:z.string().trim().min(2),type:z.enum(INGREDIENT_TYPES),unit:z.enum(INGREDIENT_UNITS),unitCost:z.number().finite().min(0).max(MAX_INGREDIENT_COST).refine(n=>Math.abs(n*100-Math.round(n*100))<=0.00001,'Usá hasta dos decimales.')});
export type IngredienteSchema=z.infer<typeof ingredienteSchema>;

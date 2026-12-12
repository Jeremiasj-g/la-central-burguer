import { z } from 'zod';
import { CATEGORY_MAX_ORDER, validateCategoryName } from '../utils/category-admin.utils';
export const categoriaSchema = z.object({
 name:z.string().trim().refine(v=>validateCategoryName(v)===null,'Ingresá un nombre válido de al menos dos caracteres.'),
 description:z.string().optional(),
 order:z.number().int().min(1,'El orden debe ser mayor a cero.').max(CATEGORY_MAX_ORDER),
});
export type CategoriaSchema = z.infer<typeof categoriaSchema>;

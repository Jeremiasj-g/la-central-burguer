import type { Category } from '../types/categoria.types';
export const CATEGORY_PAGE_SIZE = 10;
export const CATEGORY_MAX_ORDER = 2147483647;
export type CategorySortKey = 'name' | 'order' | 'active' | 'products';
export type CategorySort = { key: CategorySortKey; descending: boolean };
export type CategoryDraft = { name: string; description: string; order: number | undefined; active: boolean };
export type CategoryFormValues = Omit<CategoryDraft,'order'> & { order: number };
export function normalizeCategoryText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g,' ').trim();
}
export function categoryDraft(category?: Category | null): CategoryDraft {
  return {name: category?.name ?? '', description: category?.description ?? '', order: category?.order ?? 1, active: category?.active ?? true};
}
export function validateCategoryName(name: string) {
  return name.trim().length >= 2 && /[a-z0-9]/.test(normalizeCategoryText(name)) ? null : 'Ingresá un nombre válido de al menos dos caracteres.';
}
export function validateCategoryOrder(order: number | undefined) {
  return order !== undefined && Number.isInteger(order) && order >= 1 && order <= CATEGORY_MAX_ORDER ? null : 'Ingresá un orden entero mayor o igual a 1.';
}
export function validateCategoryDraft(draft: CategoryDraft) {
  return validateCategoryName(draft.name) ?? validateCategoryOrder(draft.order);
}
export function matchesCategory(category: Category, search: string) {
  const term = normalizeCategoryText(search);
  return normalizeCategoryText(category.name+' '+(category.description??'')).includes(term);
}
export function sortCategories(categories: Category[], sort: CategorySort, counts: ReadonlyMap<string,number> | null) {
  const value = (c: Category): string | number | null => {
    switch(sort.key) {
      case 'name': return c.name;
      case 'order': return c.order;
      case 'active': return Number(c.active);
      case 'products': return counts === null ? null : counts.get(c.id) ?? 0;
    }
  };
  return [...categories].sort((a,b)=>{
    const x=value(a),y=value(b);
    if(x===null||y===null) { if(x!==y)return x===null?1:-1; }
    else {
      const result=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es-AR',{numeric:true,sensitivity:'base'});
      if(result)return sort.descending?-result:result;
    }
    return a.order-b.order||a.name.localeCompare(b.name,'es-AR',{numeric:true,sensitivity:'base'})||a.id.localeCompare(b.id);
  });
}

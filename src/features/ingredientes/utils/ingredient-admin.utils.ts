import type { Ingredient,CreateIngredientInput } from '../types/ingrediente.types';
export const INGREDIENT_TYPES=['proteina','panificados','lacteos','verduras','insumos','bebidas','otros'] as const;
export const INGREDIENT_UNITS=['kg','gr','unidad','litro','ml','paquete'] as const;
export const MAX_INGREDIENT_COST=9999999999.99;
export const TYPE_LABELS:Record<Ingredient['type'],string>={proteina:'Proteína',panificados:'Panificados',lacteos:'Lácteos',verduras:'Verduras',insumos:'Insumos',bebidas:'Bebidas',otros:'Otros'};
export type IngredientSortKey='name'|'type'|'unit'|'unitCost'|'active'|'lastUpdatedAt';
export type IngredientSort={key:IngredientSortKey;descending:boolean};
export function normalizeIngredientText(v:string){return v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();}
export function validateIngredient(input:Partial<Omit<CreateIngredientInput,'unitCost'>>&{unitCost?:number},requireAll=false){
 if((requireAll||input.name!==undefined)&&(!input.name||input.name.trim().length<2))return 'Ingresá un nombre de al menos dos caracteres.';
 if((requireAll||input.type!==undefined)&&!INGREDIENT_TYPES.includes(input.type!))return 'Seleccioná un tipo válido.';
 if((requireAll||input.unit!==undefined)&&!INGREDIENT_UNITS.includes(input.unit!))return 'Seleccioná una unidad válida.';
 if(requireAll||input.unitCost!==undefined){const n=input.unitCost;if(n===undefined||!Number.isFinite(n)||n<0||n>MAX_INGREDIENT_COST||Math.abs(n*100-Math.round(n*100))>0.00001)return 'Ingresá un costo válido, no negativo y con hasta dos decimales.';}
 return null;
}
export function unitFamily(unit:Ingredient['unit']){return unit==='kg'||unit==='gr'?'mass':unit==='litro'||unit==='ml'?'volume':unit;}
export function sortIngredients(rows:Ingredient[],sort:IngredientSort){
 const value=(r:Ingredient):string|number|null=>{switch(sort.key){case 'name':return r.name;case 'type':return TYPE_LABELS[r.type];case 'unit':return r.unit;case 'unitCost':return r.unitCost>0?r.unitCost:null;case 'active':return Number(r.active);case 'lastUpdatedAt':{const n=Date.parse(r.lastUpdatedAt);return Number.isFinite(n)?n:null;}}};
 return [...rows].sort((a,b)=>{const x=value(a),y=value(b);if(x===null||y===null){if(x!==y)return x===null?1:-1;}else{const n=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es-AR',{numeric:true,sensitivity:'base'});if(n)return sort.descending?-n:n;}return a.name.localeCompare(b.name,'es-AR',{numeric:true,sensitivity:'base'})||a.id.localeCompare(b.id);});
}

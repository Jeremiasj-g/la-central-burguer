import type { Product } from '../types/producto.types';
export const PRODUCT_PAGE_SIZE=10;
export type ProductSortKey='name'|'category'|'ingredients'|'price'|'status';
export type ProductSort={key:ProductSortKey;descending:boolean};
export function normalizeProductText(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/\s+/g,' ').trim();}
export function sortProducts(products:Product[],sort:ProductSort,categories:Map<string,string>){
 function value(p:Product):string|number|null{
  switch(sort.key){
   case 'name':return p.name;
   case 'category':return categories.get(p.categoryId)??null;
   case 'ingredients':return p.ingredientIds?.length??0;
   case 'price':return p.currentPrice;
   case 'status':return Number(p.active)*4+Number(p.available)*2+Number(p.featured);
  }
 }
 return [...products].sort((a,b)=>{const x=value(a),y=value(b);if(x===null||y===null){if(x!==y)return x===null?1:-1;}else{const n=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es-AR',{numeric:true,sensitivity:'base'});if(n)return sort.descending?-n:n;}return a.name.localeCompare(b.name,'es-AR',{numeric:true,sensitivity:'base'})||a.id.localeCompare(b.id);});
}
export function validateProductFields(name:string,price:number|undefined,categoryId:string,categories:readonly string[]){
 if(name.trim().length<2||!/[a-z0-9]/i.test(normalizeProductText(name)))return 'Ingresá un nombre de producto válido (mínimo dos caracteres).';
 if(!categories.includes(categoryId))return 'Seleccioná una categoría existente.';
 if(price===undefined||!Number.isFinite(price)||price<0||price>=10000000000||Math.abs(price*100-Math.round(price*100))>0.00001)return 'Ingresá un precio válido, mayor o igual a cero y con hasta dos decimales.';
 return null;
}

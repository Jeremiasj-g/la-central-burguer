import type { CategoryDiscountCampaign, CategoryDiscountInput } from '../types/descuento.types';

// Devuelve la fecha civil del local, sin depender de la zona horaria del cliente.
export function businessDate(now: Date, timeZone = 'America/Argentina/Cordoba') {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const value = (type: string) => parts.find(part => part.type === type)?.value ?? '00';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function campaignStatus(c: CategoryDiscountCampaign, today: string): 'paused' | 'scheduled' | 'active' | 'finished' {
  if (!c.enabled) return 'paused';
  if (today < c.starts_on) return 'scheduled';
  if (today > c.ends_on) return 'finished';
  return 'active';
}

export function discountForCategory(campaigns: CategoryDiscountCampaign[], categoryId: string, today: string): number {
  return campaigns.reduce((best, c) => c.category_ids.includes(categoryId) && campaignStatus(c, today) === 'active'
    ? Math.max(best, Number(c.discount_percent))
    : best, 0);
}

export function discountedPrice(base: number, percent: number) {
  // El backend redondea al peso por unidad usando numeric de PostgreSQL.
  return Math.round(Math.max(0, base) * (1 - percent / 100));
}

/** Calcula la promoción efectiva de un producto sin acumular descuentos.
 * Si coincide una oferta individual y otra por categoría, se usa la mayor.
 */
export function discountForProduct(
  campaigns: CategoryDiscountCampaign[],
  productId: string,
  categoryId: string,
  today: string,
): number {
  return campaigns.reduce((best, campaign) => {
    if (campaignStatus(campaign, today) !== 'active') return best;
    const targetsProduct = campaign.product_id === productId || campaign.product_ids.includes(productId);
    const targetsCategory = campaign.category_ids.includes(categoryId);
    return targetsProduct || targetsCategory
      ? Math.max(best, Number(campaign.discount_percent))
      : best;
  }, 0);
}

export type CampaignDraft = Omit<CategoryDiscountInput,'discount_percent'> & {discount_percent:number|undefined};
export type CampaignStatus = ReturnType<typeof campaignStatus>;
export const statusLabels:Record<CampaignStatus,string>={active:'Activa',scheduled:'Programada',finished:'Finalizada',paused:'Pausada'};
export type CampaignSortKey='title'|'target'|'discount'|'start'|'end'|'status';
export type CampaignSort={key:CampaignSortKey;descending:boolean};
export const CAMPAIGN_PAGE_SIZE=10;
export function normalizeCampaignText(text:string){return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();}
export function validCampaignDate(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))return false;
 const day=new Date(value+'T00:00:00Z');
 return Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===value;
}
export function validateCampaign(input:CampaignDraft){
 const title=input.title.trim();
 if(title.length<3||title.length>100)return 'Ingresá un nombre de entre 3 y 100 caracteres.';
 const categories=input.category_ids??[],products=input.product_ids??[];
 if((categories.length>0&&(input.product_id||products.length>0))||(input.product_id&&products.length>0))return 'Elegí únicamente productos o categorías.';
 if(!categories.length&&!products.length&&!input.product_id)return 'Seleccioná al menos una categoría o un producto.';
 const n=input.discount_percent;
 if(n===undefined||!Number.isFinite(n)||n<0.01||n>99.99||Math.abs(n*100-Math.round(n*100))>0.00001)return 'Ingresá un descuento entre 0,01 y 99,99 %, con hasta dos decimales.';
 if(!validCampaignDate(input.starts_on)||!validCampaignDate(input.ends_on))return 'Ingresá fechas válidas de inicio y fin.';
 if(input.ends_on<input.starts_on)return 'La fecha de fin debe ser igual o posterior al inicio.';
 return null;
}
export function campaignFingerprint(input:CampaignDraft){
 return JSON.stringify({...input,title:input.title.trim(),category_ids:[...input.category_ids].sort(),product_ids:[...input.product_ids].sort()});
}
export function campaignProductIds(c:CategoryDiscountCampaign){return c.product_ids?.length?c.product_ids:c.product_id?[c.product_id]:[];}
export function campaignTarget(c:CategoryDiscountCampaign,categories:ReadonlyMap<string,string>,products:ReadonlyMap<string,string>){
 const ids=campaignProductIds(c);
 return ids.length?'Productos · '+ids.map(id=>products.get(id)??'Producto no disponible').join(' · '):'Categorías · '+c.category_ids.map(id=>categories.get(id)??'Categoría no disponible').join(' · ');
}
export function sortCampaigns(rows:CategoryDiscountCampaign[],sort:CampaignSort,today:string,target:(c:CategoryDiscountCampaign)=>string){
 const value=(c:CategoryDiscountCampaign):string|number=>{switch(sort.key){case 'title':return c.title;case 'target':return target(c);case 'discount':return Number(c.discount_percent);case 'start':return c.starts_on;case 'end':return c.ends_on;case 'status':return statusLabels[campaignStatus(c,today)];}};
 return [...rows].sort((a,b)=>{const x=value(a),y=value(b);const n=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'es-AR',{numeric:true,sensitivity:'base'});return n?(sort.descending?-n:n):a.title.localeCompare(b.title,'es-AR',{sensitivity:'base'})||a.id.localeCompare(b.id);});
}

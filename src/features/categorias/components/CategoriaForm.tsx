'use client';
import { useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { Textarea } from '@/shared/components/ui/Textarea';
import { CATEGORY_MAX_ORDER, validateCategoryDraft, type CategoryDraft, type CategoryFormValues } from '../utils/category-admin.utils';

const labelClass = 'mb-1.5 block text-[11px] font-medium text-neutral-500';
const inputClass = '!h-10 !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !px-3 !text-[13px] !font-normal !text-neutral-900 !shadow-none placeholder:!text-neutral-400 focus:!border-central-orange/45 focus:!bg-white focus:!ring-central-orange/10';

export function CategoriaForm({values,onChange,editing,isSaving,error,onSubmit,onCancel}:{values:CategoryDraft;onChange:(v:CategoryDraft)=>void;editing:boolean;isSaving:boolean;error:string|null;onSubmit:(v:CategoryFormValues)=>void;onCancel:()=>void}){
 const [validation,setValidation]=useState<string|null>(null);
 function change(v:CategoryDraft){setValidation(null);onChange(v);}
 return <form className="space-y-4" onSubmit={event=>{event.preventDefault();if(isSaving)return;const issue=validateCategoryDraft(values);setValidation(issue);if(!issue)onSubmit({...values,name:values.name.trim(),description:values.description.trim(),order:values.order!});}}>
  {(validation||error)&&<p role="alert" className="rounded-[11px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{validation||error}</p>}
  <fieldset disabled={isSaving} className="min-w-0 space-y-4">
   <div><label htmlFor="category-name" className={labelClass}>Nombre de la categoría</label><Input id="category-name" className={inputClass} value={values.name} onChange={e=>change({...values,name:e.target.value})} placeholder="Ej.: Hamburguesas" required/></div>
   <div><label htmlFor="category-description" className={labelClass}>Descripción</label><Textarea id="category-description" className="!min-h-24 !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !px-3 !py-2.5 !text-[13px] !font-normal !text-neutral-900 !shadow-none placeholder:!text-neutral-400 focus:!border-central-orange/45 focus:!bg-white focus:!ring-central-orange/10" value={values.description} onChange={e=>change({...values,description:e.target.value})} placeholder="Ej.: Hamburguesas clásicas y especiales"/></div>
   <div><label htmlFor="category-order" className={labelClass}>Orden de visualización</label><NumericInput id="category-order" className={inputClass} kind="integer" min={1} max={CATEGORY_MAX_ORDER} value={values.order} onValueChange={order=>change({...values,order})} placeholder="Ej.: 1" required/><p className="mt-1.5 text-[11px] text-neutral-500">Define la posición de esta sección en el menú.</p></div>
   <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-neutral-100 pt-4"><span className="min-w-0"><span className="block text-[12px] font-medium text-neutral-800">Categoría activa</span><span className="mt-0.5 block text-[11px] leading-4 text-neutral-500">Visible en el menú público.</span></span><span className="relative shrink-0"><input type="checkbox" role="switch" className="peer sr-only" checked={values.active} onChange={e=>change({...values,active:e.target.checked})}/><span aria-hidden="true" className="block h-6 w-11 rounded-full bg-neutral-300 transition-colors duration-200 motion-reduce:transition-none peer-checked:bg-central-orange peer-focus-visible:ring-2 peer-focus-visible:ring-central-orange/30 peer-disabled:opacity-50"/><span aria-hidden="true" className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(17,16,15,.08)] transition-transform duration-200 motion-reduce:transition-none peer-checked:translate-x-5"/></span></label>
  </fieldset>
  <div className="flex min-w-0 justify-end gap-2 border-t border-neutral-100 pt-4"><Button type="button" variant="secondary" className="!h-9 !rounded-[11px] !px-3.5 !text-[12px] !font-medium !shadow-none" onClick={onCancel} disabled={isSaving}>Cancelar</Button><Button type="submit" className="!h-9 !rounded-[11px] !px-3.5 !text-[12px] !font-medium !shadow-none" disabled={isSaving}>{isSaving?'Guardando…':editing?'Guardar cambios':'Crear categoría'}</Button></div>
 </form>;
}

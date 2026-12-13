'use client';

import { useEffect,useRef,useState } from 'react';
import type { Ingredient } from '../types/ingrediente.types';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { NumericInput } from '@/shared/components/ui/NumericInput';
import { Select } from '@/shared/components/ui/Select';
import { SupplierCombobox } from './SupplierCombobox';
import { validateIngredient,MAX_INGREDIENT_COST,unitFamily,normalizeIngredientText } from '../utils/ingredient-admin.utils';
import { formatCurrency } from '@/shared/utils/format.utils';

const labelClass = 'mb-1.5 block text-[11px] font-medium text-neutral-500';
const inputClass = '!h-10 !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !px-3 !text-[13px] !font-normal !text-neutral-900 !shadow-none placeholder:!text-neutral-400 focus:!border-central-orange/45 focus:!bg-white focus:!ring-central-orange/10';

const INGREDIENT_TYPE_OPTIONS = [
  { value: 'proteina', label: 'Proteína' },
  { value: 'panificados', label: 'Panificados' },
  { value: 'lacteos', label: 'Lácteos' },
  { value: 'verduras', label: 'Verduras' },
  { value: 'insumos', label: 'Insumos' },
  { value: 'bebidas', label: 'Bebidas' },
  { value: 'otros', label: 'Otros' },
] as const;

const INGREDIENT_UNIT_OPTIONS = [
  { value: 'kg', label: 'kg' },
  { value: 'gr', label: 'gr' },
  { value: 'unidad', label: 'unidad' },
  { value: 'litro', label: 'litro' },
  { value: 'ml', label: 'ml' },
  { value: 'paquete', label: 'paquete' },
] as const;

type IngredientFormValues = { name: string; type: Ingredient['type']; unit: Ingredient['unit']; unitCost: number; supplier?: string; active: boolean };
export function IngredienteForm({ ingredient, suppliers, isSaving, onSubmit, onCancel,onDirtyChange,error }: { ingredient?: Ingredient | null; suppliers: string[]; isSaving?: boolean; onDirtyChange:(dirty:boolean)=>void; error:string|null; onSubmit: (values: IngredientFormValues) => void; onCancel: () => void }) {
  const [values, setValues] = useState<Omit<IngredientFormValues,'unitCost'>&{unitCost:number|undefined}>({ name: ingredient?.name ?? '', type: ingredient?.type ?? 'otros', unit: ingredient?.unit ?? 'unidad', unitCost: ingredient?.unitCost, supplier: ingredient?.supplier ?? '', active: ingredient?.active ?? true });

  const initial=useRef(JSON.stringify(values));
  const [validation,setValidation]=useState<string|null>(null);
  useEffect(()=>{onDirtyChange(JSON.stringify(values)!==initial.current);},[values,onDirtyChange]);
  useEffect(()=>()=>onDirtyChange(false),[onDirtyChange]);
  const changedUnit=!!ingredient&&values.unit!==ingredient.unit;
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      if(isSaving)return;
      const issue=validateIngredient(values,true);
      if(issue){setValidation(issue);return;}
      setValidation(null);
      {
        const supplied = (values.supplier ?? '').trim().replace(/\s+/g, ' ');
        const matched = suppliers.find(option => normalizeIngredientText(option)===normalizeIngredientText(supplied));
        onSubmit({ ...values,name:values.name.trim(),unitCost:values.unitCost!, supplier: matched ?? supplied });
      }
    }}>
      {(validation||error)&&<p role="alert" className="text-xs text-red-700">{validation||error}</p>}
      <fieldset disabled={isSaving} className="min-w-0 space-y-4">
      <div>
        <label htmlFor="ingredient-name" className={labelClass}>Nombre del ingrediente</label>
        <Input id="ingredient-name" className={inputClass} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} placeholder="Ej. Pan de hamburguesa" required />
      </div>
      <div>
        <label htmlFor="ingredient-supplier" className={labelClass}>Proveedor</label>
        <SupplierCombobox id="ingredient-supplier" value={values.supplier ?? ''} suppliers={suppliers}
          disabled={isSaving} onChange={supplier => setValues(current => ({ ...current, supplier }))}
          placeholder="Buscar o escribir un proveedor..." />
        <p className="mt-1.5 text-[10px] text-neutral-400">Seleccioná un proveedor existente o escribí uno nuevo. Es opcional.</p>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <span className={labelClass}>Tipo de ingrediente</span>
          <Select
            aria-label="Tipo de ingrediente"
            variant="light" disabled={isSaving}
            value={values.type}
            options={INGREDIENT_TYPE_OPTIONS}
            onValueChange={(type) => setValues({ ...values, type: type as Ingredient['type'] })}
            className="!h-10 !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !text-[12px] !font-normal !shadow-none"
            contentClassName="!rounded-[13px] !shadow-[0_4px_14px_rgba(17,16,15,.08)]"
          />
        </div>
        <div className="min-w-0">
          <span className={labelClass}>Unidad de medida</span>
          <Select
            aria-label="Unidad de medida"
            variant="light" disabled={isSaving}
            value={values.unit}
            options={INGREDIENT_UNIT_OPTIONS}
            onValueChange={(unit) => setValues({ ...values, unit: unit as Ingredient['unit'],unitCost:unit===values.unit?values.unitCost:unit===ingredient?.unit?ingredient.unitCost:undefined })}
            className="!h-10 !rounded-[11px] !border-neutral-200/80 !bg-[#f7f7f9] !text-[12px] !font-normal !shadow-none"
            contentClassName="!rounded-[13px] !shadow-[0_4px_14px_rgba(17,16,15,.08)]"
          />
        </div>
      </div>
      <div className="min-w-0">
        <label htmlFor="ingredient-unit-cost" className={labelClass}>Costo por {values.unit}</label>
        <NumericInput id="ingredient-unit-cost" kind="money" liveMoneyFormat zeroAsEmpty={false} key={values.unit} min={0} max={MAX_INGREDIENT_COST} placeholder="Ej.: $12.500,50" required
          className={inputClass + ' !border-neutral-300 !bg-white hover:!border-neutral-400'}
          value={values.unitCost}
          onValueChange={(value) => setValues({ ...values, unitCost: value })}
        />
        <p className="mt-1.5 text-[11px] leading-5 text-neutral-500">
          Costo por unidad base de compra. {values.unitCost!==undefined&&values.unitCost > 0 ? 'Costo actual: ' + formatCurrency(values.unitCost) + ' / ' + values.unit : 'Cargá un costo mayor que cero para completar los análisis de recetas.'}
        </p>
      </div>
      {changedUnit&&<p className="text-xs text-amber-700">Ingresá el costo correspondiente a la nueva unidad. {ingredient&&unitFamily(ingredient.unit)!==unitFamily(values.unit)?'Si está asociado a recetas, no se permite cambiar a una familia de unidades incompatible.':''}</p>}
      <div className="border-t border-neutral-100 pt-4">
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-[12px] font-medium text-neutral-800">Ingrediente activo</span>
            <span className="mt-0.5 block text-[11px] leading-4 text-neutral-500">Disponible para asociar a nuevos productos.</span>
          </span>
          <span className="relative shrink-0"><input type="checkbox" role="switch" className="peer sr-only" checked={values.active} onChange={event=>setValues({...values,active:event.target.checked})}/><span aria-hidden="true" className="block h-6 w-11 rounded-full bg-neutral-300 transition-colors duration-200 motion-reduce:transition-none peer-checked:bg-central-orange peer-focus-visible:ring-2 peer-focus-visible:ring-central-orange/30"/><span aria-hidden="true" className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(17,16,15,.08)] transition-transform duration-200 motion-reduce:transition-none peer-checked:translate-x-5"/></span>
        </label>
      </div>
      </fieldset>
      <div className="flex min-w-0 justify-end gap-2 border-t border-neutral-100 pt-4">
        <Button type="button" variant="secondary" className="!rounded-[11px] !border-neutral-200 !bg-[#f7f7f9] !px-4 !text-[12px] !font-medium !text-neutral-600 !shadow-none hover:!bg-neutral-100" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
        <Button type="submit" className="!rounded-[11px] !px-4 !text-[12px] !font-medium !shadow-none" disabled={isSaving}>{isSaving ? 'Guardando...' : 'Guardar ingrediente'}</Button>
      </div>
    </form>
  );
}

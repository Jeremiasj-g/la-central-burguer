'use client';

import { Edit3, History, Package, Power, Trash2 } from 'lucide-react';
import { ReportSortableHeader } from '@/features/reportes/components/ReportSortableHeader';
import { Select } from '@/shared/components/ui/Select';
import { TYPE_LABELS,type IngredientSort,type IngredientSortKey } from '../utils/ingredient-admin.utils';
import type { Ingredient } from '../types/ingrediente.types';
import { formatCurrency, formatDateTime } from '@/shared/utils/format.utils';

type IngredienteTableProps = {
  ingredients: Ingredient[];
  sort:IngredientSort;onSort:(key:IngredientSortKey)=>void;busy:boolean;hasFilters:boolean;
  onEdit: (ingredient: Ingredient) => void;
  onHistory: (ingredient: Ingredient) => void;
  onDelete: (id: string) => void;
  onToggleActive: (id: string) => void;
};

const iconButtonClass = 'grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-neutral-200/80 bg-white text-neutral-600 outline-none transition-[background-color,border-color,color,transform] duration-200 hover:border-central-orange/35 hover:bg-central-orange/[.06] hover:text-central-orange focus-visible:ring-2 focus-visible:ring-central-orange/25 active:scale-[.97] motion-reduce:transition-none disabled:opacity-45 disabled:cursor-not-allowed';

function IngredientStatus({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${active ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/75' : 'bg-neutral-100 text-neutral-500 ring-neutral-200'}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? 'bg-emerald-500' : 'bg-neutral-400'}`} />
      {active ? 'Activo' : 'Inactivo'}
    </span>
  );
}

function IngredientActions({ ingredient, onEdit, onHistory, onDelete, onToggleActive,busy }: { ingredient: Ingredient } & Pick<IngredienteTableProps,'onEdit'|'onHistory'|'onDelete'|'onToggleActive'|'busy'>) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <button type="button" aria-label={ingredient.active ? 'Desactivar ingrediente' : 'Activar ingrediente'} title={ingredient.active ? 'Desactivar ingrediente' : 'Activar ingrediente'} className={iconButtonClass} disabled={busy} onClick={() => onToggleActive(ingredient.id)}>
        <Power size={15} strokeWidth={1.8} />
      </button>
      <button type="button" aria-label={'Ver historial de costos de ' + ingredient.name} title="Historial de costos" className={iconButtonClass} disabled={busy} onClick={() => onHistory(ingredient)}>
        <History size={15} strokeWidth={1.8} />
      </button>
      <button type="button" aria-label="Editar ingrediente" title="Editar ingrediente" className={iconButtonClass} disabled={busy} onClick={() => onEdit(ingredient)}>
        <Edit3 size={15} strokeWidth={1.8} />
      </button>
      <button type="button" aria-label="Eliminar ingrediente" title="Eliminar ingrediente" className={`${iconButtonClass} !border-red-200/80 !bg-red-50 !text-red-600 hover:!border-red-300 hover:!bg-red-100`} disabled={busy} onClick={() => onDelete(ingredient.id)}>
        <Trash2 size={15} strokeWidth={1.8} />
      </button>
    </div>
  );
}

export function IngredienteTable({ ingredients, onEdit, onHistory, onDelete, onToggleActive,sort,onSort,busy,hasFilters }: IngredienteTableProps) {
  if (ingredients.length === 0) {
    return (
      <div className="flex min-h-[230px] flex-col items-center justify-center rounded-[20px] border border-neutral-200/70 bg-white p-6 text-center xl:border-0 xl:rounded-none">
        <span className="grid h-12 w-12 place-items-center rounded-[14px] bg-[#f7f7f9] text-neutral-400"><Package size={22} strokeWidth={1.7} /></span>
        <h3 className="mt-3 text-[14px] font-semibold text-neutral-900">{hasFilters?'No encontramos ingredientes':'Todavía no hay ingredientes'}</h3>
        <p className="mt-1 text-[12px] text-neutral-500">{hasFilters?'Probá con otra búsqueda o limpiá los filtros.':'Agregá un ingrediente para empezar.'}</p>
      </div>
    );
  }

  return (
    <section aria-label="Ingredientes registrados" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2 xl:hidden"><span className="text-xs text-neutral-600">Ordenar por</span><div className="w-40"><Select variant="light" aria-label="Ordenar ingredientes" value={sort.key} options={[{value:'name',label:'Ingrediente'},{value:'type',label:'Tipo'},{value:'unit',label:'Unidad'},{value:'unitCost',label:'Costo base'},{value:'active',label:'Estado'},{value:'lastUpdatedAt',label:'Actualización'}]} onValueChange={v=>{if(v!==sort.key)onSort(v as IngredientSortKey);}} contentClassName="!shadow-[0_4px_14px_rgba(17,16,15,.08)]"/></div><button type="button" className="rounded-sm border border-neutral-200 bg-white px-3 py-2 text-xs focus-visible:outline-central-orange" onClick={()=>onSort(sort.key)}>{sort.descending?'Descendente ↓':'Ascendente ↑'}</button></div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:hidden">
        {ingredients.map((ingredient) => (
          <article key={ingredient.id} className="flex min-w-0 flex-col rounded-[17px] border border-neutral-200/75 bg-white p-4 transition-colors duration-200 motion-reduce:transition-none hover:border-neutral-300">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-[#f7f7f9] text-neutral-500"><Package size={17} strokeWidth={1.8} /></span>
              <IngredientStatus active={ingredient.active} />
            </div>
            <h3 className="mt-3 truncate text-[14px] font-semibold tracking-[-.015em] text-neutral-900" title={ingredient.name}>{ingredient.name}</h3>
            <p className="mt-1 truncate text-[12px] text-neutral-500" title={ingredient.supplier ?? 'Sin proveedor'}>{ingredient.supplier || 'Sin proveedor'}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-neutral-100 pt-3">
              <div className="min-w-0">
                <p className="text-[10px] text-neutral-400">Tipo</p>
                <p className="mt-0.5 truncate text-[12px] font-medium capitalize text-neutral-700" title={ingredient.type}>{TYPE_LABELS[ingredient.type]}</p>
              </div>
              <div className="min-w-0 border-l border-neutral-200/75 pl-3">
                <p className="text-[10px] text-neutral-400">Unidad</p>
                <p className="mt-0.5 truncate text-[12px] font-medium text-neutral-700" title={ingredient.unit}>{ingredient.unit}</p>
              </div>
            </div>
            <div className="mt-3 flex min-w-0 items-center justify-between gap-2 py-2">
              <span className="text-[10px] text-neutral-500">Costo base / {ingredient.unit}</span>
              <span className="truncate text-[12px] font-semibold tabular-nums text-neutral-800">{ingredient.unitCost > 0 ? formatCurrency(ingredient.unitCost) : 'Pendiente'}</span>
            </div>
            <div className="mt-auto flex items-end justify-between gap-2 border-t border-neutral-100 pt-3">
              <div className="min-w-0">
                <p className="text-[10px] text-neutral-400">Actualización</p>
                <p className="mt-1 truncate text-[11px] text-neutral-500" title={formatDateTime(ingredient.lastUpdatedAt)}>{formatDateTime(ingredient.lastUpdatedAt)}</p>
              </div>
              <IngredientActions ingredient={ingredient} onEdit={onEdit} onHistory={onHistory} onDelete={onDelete} onToggleActive={onToggleActive} busy={busy} />
            </div>
          </article>
        ))}
      </div>

      <div className="hidden min-w-0 overflow-x-auto bg-white xl:block">
        <table className="w-full min-w-[880px] table-fixed text-left text-[12px] text-neutral-700">
          <colgroup>
            <col className="w-[21%]" />
            <col className="w-[11%]" />
            <col className="w-[9%]" />
            <col className="w-[14%]" />
            <col className="w-[12%]" />
            <col className="w-[14%]" />
            <col className="w-[19%]" />
          </colgroup>
          <thead className="border-b border-neutral-100 bg-[#f8f8f9] text-[11px] font-medium text-neutral-500">
            <tr>
              <ReportSortableHeader label="Ingrediente" column="name" sort={sort} onSort={()=>onSort('name')} align="left"/>
              <ReportSortableHeader label="Tipo" column="type" sort={sort} onSort={()=>onSort('type')} align="left"/>
              <ReportSortableHeader label="Unidad" column="unit" sort={sort} onSort={()=>onSort('unit')} align="left"/>
              <ReportSortableHeader label="Costo base" column="unitCost" sort={sort} onSort={()=>onSort('unitCost')} align="right"/>
              <ReportSortableHeader label="Estado" column="active" sort={sort} onSort={()=>onSort('active')} align="left"/>
              <ReportSortableHeader label="Actualización" column="lastUpdatedAt" sort={sort} onSort={()=>onSort('lastUpdatedAt')} align="left"/>
              <th scope="col" className="border-b border-neutral-200 px-3 py-3.5 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {ingredients.map((ingredient) => (
              <tr key={ingredient.id} className="transition-colors duration-200 motion-reduce:transition-none hover:bg-[#fafafa]">
                <td className="px-4 py-4">
                  <p className="truncate text-[12px] font-semibold text-neutral-900" title={ingredient.name}>{ingredient.name}</p>
                  <p className="mt-1 truncate text-[11px] text-neutral-500" title={ingredient.supplier ?? 'Sin proveedor'}>{ingredient.supplier || 'Sin proveedor'}</p>
                </td>
                <td className="px-4 py-4">
                  <span className="inline-flex max-w-full truncate rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-medium capitalize text-neutral-600">{TYPE_LABELS[ingredient.type]}</span>
                </td>
                <td className="px-3 py-4 text-[11px] text-neutral-600">{ingredient.unit}</td>
                <td className="px-3 py-4 text-right">
                  <p className="truncate text-[12px] font-semibold tabular-nums text-neutral-800" title={ingredient.unitCost > 0 ? formatCurrency(ingredient.unitCost) : 'Pendiente'}>
                    {ingredient.unitCost > 0 ? formatCurrency(ingredient.unitCost) : '—'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-neutral-400">por {ingredient.unit}</p>
                </td>
                <td className="px-3 py-4"><IngredientStatus active={ingredient.active} /></td>
                <td className="px-4 py-4">
                  <p className="truncate text-[11px] text-neutral-500" title={formatDateTime(ingredient.lastUpdatedAt)}>{formatDateTime(ingredient.lastUpdatedAt)}</p>
                </td>
                <td className="px-3 py-4"><IngredientActions ingredient={ingredient} onEdit={onEdit} onHistory={onHistory} onDelete={onDelete} onToggleActive={onToggleActive} busy={busy} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

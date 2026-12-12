'use client';

import { Edit3, Layers, Power, Trash2 } from 'lucide-react';
import { ReportSortableHeader } from '@/features/reportes/components/ReportSortableHeader';
import { Select } from '@/shared/components/ui/Select';
import type { CategorySort,CategorySortKey } from '../utils/category-admin.utils';
import type { Category } from '../types/categoria.types';

type CategoriaTableProps = {
  categories: Category[];
  counts: ReadonlyMap<string,number>|null;
  sort:CategorySort;
  onSort:(key:CategorySortKey)=>void;
  hasFilters:boolean;
  busy:boolean;
  onEdit: (category: Category) => void;
  onDelete: (id: string) => void;
  onToggleActive: (id: string) => void;
};

const iconButtonClass = 'grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-neutral-200/80 bg-white text-neutral-600 outline-none transition-[background-color,border-color,color,transform] duration-200 hover:border-central-orange/35 hover:bg-central-orange/[.06] hover:text-central-orange focus-visible:ring-2 focus-visible:ring-central-orange/25 active:scale-[.97] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-45';

function CategoryStatus({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${active ? 'bg-emerald-50 text-emerald-700 ring-emerald-200/75' : 'bg-neutral-100 text-neutral-500 ring-neutral-200'}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? 'bg-emerald-500' : 'bg-neutral-400'}`} />
      {active ? 'Activa' : 'Inactiva'}
    </span>
  );
}

function CategoryActions({ category, onEdit, onDelete, onToggleActive, busy, productCount }: { category: Category;productCount:number|null } & Pick<CategoriaTableProps,'onEdit'|'onDelete'|'onToggleActive'|'busy'>) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <button type="button" aria-label={category.active ? 'Desactivar categoría' : 'Activar categoría'} title={category.active ? 'Desactivar categoría' : 'Activar categoría'} className={iconButtonClass} disabled={busy} onClick={() => onToggleActive(category.id)}>
        <Power size={15} strokeWidth={1.8} />
      </button>
      <button type="button" aria-label="Editar categoría" title="Editar categoría" className={iconButtonClass} disabled={busy} onClick={() => onEdit(category)}>
        <Edit3 size={15} strokeWidth={1.8} />
      </button>
      <button type="button" aria-label={productCount===null?'Eliminar categoría: productos sin verificar':productCount>0?'Eliminar categoría: mové los productos asociados primero':'Eliminar categoría'} title={productCount===null?'No se pudo verificar la cantidad de productos':productCount>0?'Mové los productos asociados antes de eliminar':'Eliminar categoría'} disabled={busy||productCount===null||productCount>0} className={`${iconButtonClass} !border-red-200/80 !bg-red-50 !text-red-600 hover:!border-red-300 hover:!bg-red-100`} onClick={() => onDelete(category.id)}>
        <Trash2 size={15} strokeWidth={1.8} />
      </button>
    </div>
  );
}

export function CategoriaTable({ categories, counts,sort,onSort,hasFilters,busy,onEdit,onDelete,onToggleActive }: CategoriaTableProps) {
  if (categories.length === 0) {
    return (
      <div className="flex min-h-[230px] flex-col items-center justify-center rounded-[20px] border border-neutral-200/70 bg-white p-6 text-center xl:rounded-none xl:border-0">
        <span className="grid h-12 w-12 place-items-center rounded-[14px] bg-[#f7f7f9] text-neutral-400"><Layers size={22} strokeWidth={1.7} /></span>
        <h3 className="mt-3 text-[14px] font-semibold text-neutral-900">{hasFilters?'No encontramos categorías':'Todavía no hay categorías'}</h3>
        <p className="mt-1 text-[12px] text-neutral-500">{hasFilters?'Probá con otra búsqueda o limpiá los filtros.':'Creá una categoría para organizar tu menú.'}</p>
      </div>
    );
  }

  return (
    <section aria-label="Categorías registradas" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2 xl:hidden"><span className="text-xs text-neutral-600">Ordenar por</span><div className="w-40"><Select aria-label="Ordenar categorías" variant="light" value={sort.key} options={[{value:'order',label:'Orden'},{value:'name',label:'Categoría'},{value:'products',label:'Productos'},{value:'active',label:'Estado'}]} onValueChange={v=>{if(v!==sort.key)onSort(v as CategorySortKey);}} contentClassName="!shadow-[0_4px_14px_rgba(17,16,15,.08)]"/></div><button type="button" className="rounded-sm border border-neutral-200 bg-white px-3 py-2 text-xs focus-visible:outline-central-orange" onClick={()=>onSort(sort.key)}>{sort.descending?'Descendente ↓':'Ascendente ↑'}</button></div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:hidden">
        {categories.map((category) => (
          <article key={category.id} className="flex min-w-0 flex-col rounded-[17px] border border-neutral-200/75 bg-white p-4 transition-colors duration-200 hover:border-neutral-300 motion-reduce:transition-none">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-[#f7f7f9] text-neutral-500"><Layers size={17} strokeWidth={1.8} /></span>
              <CategoryStatus active={category.active} />
            </div>
            <h3 className="mt-3 truncate text-[14px] font-semibold tracking-[-.015em] text-neutral-900" title={category.name}>{category.name}</h3>
            <p className="mt-1 line-clamp-2 min-h-9 break-words text-[12px] leading-[18px] text-neutral-500" title={category.description}>{category.description || 'Sin descripción'}</p>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-neutral-100 pt-3">
              <div className="text-[11px] text-neutral-500"><p>Orden <span className="font-semibold tabular-nums text-neutral-800">{category.order}</span></p><p>Productos <span className="font-semibold tabular-nums text-neutral-800">{counts===null?'—':counts.get(category.id)??0}</span></p></div>
              <CategoryActions category={category} onEdit={onEdit} onDelete={onDelete} onToggleActive={onToggleActive} busy={busy} productCount={counts===null?null:counts.get(category.id)??0} />
            </div>
          </article>
        ))}
      </div>

      <div className="hidden min-w-0 overflow-x-auto bg-white xl:block">
        <table className="w-full min-w-[630px] table-fixed text-left text-[12px] text-neutral-700">
          <colgroup><col className="w-[35%]"/><col className="w-[13%]"/><col className="w-[14%]"/><col className="w-[15%]"/><col className="w-[23%]"/></colgroup>
          <thead className="border-b border-neutral-100 bg-[#f8f8f9] text-[11px] font-medium text-neutral-500">
            <tr>
              <ReportSortableHeader label="Categoría" column="name" sort={sort} onSort={()=>onSort('name')} align="left"/>
              <ReportSortableHeader label="Orden" column="order" sort={sort} onSort={()=>onSort('order')}/>
              <ReportSortableHeader label="Productos" column="products" sort={sort} onSort={()=>onSort('products')}/>
              <ReportSortableHeader label="Estado" column="active" sort={sort} onSort={()=>onSort('active')} align="left"/>
              <th scope="col" className="border-b border-neutral-200 px-4 py-3 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {categories.map((category) => (
              <tr key={category.id} className="transition-colors duration-200 motion-reduce:transition-none hover:bg-[#fafafa]">
                <td className="px-4 py-3.5">
                  <p className="truncate text-[12px] font-semibold text-neutral-900" title={category.name}>{category.name}</p>
                  <p className="mt-1 truncate text-[11px] text-neutral-500" title={category.description}>{category.description || 'Sin descripción'}</p>
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{category.order}</td><td className="px-4 py-3.5 text-right tabular-nums text-neutral-600">{counts===null?'—':counts.get(category.id)??0}</td>
                <td className="px-4 py-3.5"><CategoryStatus active={category.active} /></td>
                <td className="px-4 py-3.5"><CategoryActions category={category} onEdit={onEdit} onDelete={onDelete} onToggleActive={onToggleActive} busy={busy} productCount={counts===null?null:counts.get(category.id)??0} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

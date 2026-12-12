export function IngredienteTableSkeleton({rows=10}:{rows?:number}) {
  return (
    <div role="status" aria-label="Cargando ingredientes" className="min-w-0 animate-pulse motion-reduce:animate-none">
      <div className="grid gap-3 sm:grid-cols-2 xl:hidden">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="rounded-[17px] border border-neutral-200/75 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="h-9 w-9 rounded-[11px] bg-neutral-100" />
              <div className="h-6 w-20 rounded-full bg-neutral-100" />
            </div>
            <div className="mt-4 h-4 w-32 rounded-lg bg-neutral-100" />
            <div className="mt-2 h-3 w-48 max-w-full rounded-lg bg-neutral-100" />
            <div className="mt-4 h-16 w-full rounded-[12px] bg-neutral-100" />
            <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3">
              <div className="h-4 w-24 rounded-lg bg-neutral-100" />
              <div className="h-9 w-28 rounded-[10px] bg-neutral-100" />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-[20px] border border-neutral-200/75 bg-white xl:block"><table className="w-full min-w-[880px] table-fixed text-left text-[12px]"><colgroup>{[21,11,9,14,12,14,19].map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup><thead className="bg-[#f8f8f9] text-[11px] text-neutral-500"><tr>{['Ingrediente','Tipo','Unidad','Costo base','Estado','Actualización','Acciones'].map((label,i)=><th key={label} scope="col" className={'border-b border-neutral-200 px-4 py-3 font-medium '+([3,6].includes(i)?'text-right':'text-left')}>{label}</th>)}</tr></thead><tbody className="divide-y divide-neutral-100">{Array.from({length:rows},(_,i)=><tr key={i}>{Array.from({length:7},(_,j)=><td key={j} className="px-3 py-4">{j===0?<div className="space-y-1"><div className="h-4 w-4/5 rounded bg-neutral-100"/><div className="h-3 w-3/5 rounded bg-neutral-100"/></div>:<div className={'rounded bg-neutral-100 '+(j===6?'h-9 w-full':j===4?'h-6 w-16 max-w-full':'h-4 w-4/5')}/>}</td>)}</tr>)}</tbody></table></div>
      <div className="h-14 bg-neutral-100 rounded-b-xl"/>
    </div>
  );
}

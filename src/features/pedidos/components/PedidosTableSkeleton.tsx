function SkeletonLine({ className = '' }: { className?: string }) {
  return <span className={`block rounded-lg bg-neutral-100 ${className}`} aria-hidden="true" />;
}

export function PedidosTableSkeleton() {
  return (
    <div role="status" aria-label="Cargando pedidos" className="min-w-0 animate-pulse motion-reduce:animate-none">
      <div className="grid gap-3 sm:grid-cols-2 xl:hidden">
        {Array.from({ length: 10 }, (_, index) => (
          <div key={index} className="rounded-[18px] border border-neutral-200/75 bg-white p-4">
            <div className="flex items-center justify-between gap-3 border-b border-neutral-100 pb-3">
              <SkeletonLine className="h-4 w-28" />
              <SkeletonLine className="h-6 w-20 rounded-full" />
            </div>
            <SkeletonLine className="mt-4 h-4 w-36" />
            <SkeletonLine className="mt-2 h-3 w-28" />
            <SkeletonLine className="mt-4 h-3 w-full" />
            <SkeletonLine className="mt-2 h-3 w-3/4" />
            <SkeletonLine className="mt-4 h-16 w-full rounded-xl" />
            <div className="mt-4 flex items-end justify-between">
              <SkeletonLine className="h-6 w-24" />
              <SkeletonLine className="h-9 w-20" />
            </div>
          </div>
        ))}
      </div>

      <div className="hidden overflow-hidden rounded-[20px] border border-neutral-200/75 bg-white xl:block">
        <table className="w-full min-w-[900px] table-fixed"><colgroup>{[17,17,19,11,13,10,13].map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup><thead className="bg-neutral-50"><tr>{['Pedido','Cliente','Productos','Estado','Fecha','Total','Acciones'].map(label=><th key={label} className="px-4 py-3 text-left text-[11px] font-medium text-neutral-500">{label}</th>)}</tr></thead><tbody>{Array.from({length:10},(_,i)=><tr key={i} className="h-[106px] border-t border-neutral-100">{Array.from({length:7},(_,j)=><td key={j} className="px-4 py-3 align-top"><SkeletonLine className="h-4 w-full"/><SkeletonLine className="mt-2 h-3 w-2/3"/></td>)}</tr>)}</tbody></table>
      </div>
    </div>
  );
}

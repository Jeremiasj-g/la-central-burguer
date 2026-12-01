import Skeleton from 'react-loading-skeleton';

export function DeliveryDriverSkeleton() {
  return (
    <main aria-busy="true" aria-label="Cargando panel de reparto" className="min-h-screen bg-[#F2F2F7] pb-20">
      <header className="border-b border-black/[0.06]"><div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3.5 sm:px-6"><Skeleton width={40} height={40} borderRadius={13}/><div className="flex-1"><Skeleton width={120} height={11}/><Skeleton width={165} height={18}/></div><Skeleton circle width={36} height={36}/><Skeleton circle width={36} height={36}/></div></header>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <Skeleton width={180} height={30}/><Skeleton width="80%" height={14}/>
        <div className="mt-5"><Skeleton height={54} borderRadius={16}/></div>
        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          <div className="col-span-3 px-1 py-3 sm:col-span-6"><Skeleton width={46} height={13}/><Skeleton width={170} height={50}/><Skeleton width={120} height={13}/></div>
          {Array.from({ length: 3 }, (_,i) => <div key={i} className="rounded-[18px] border border-black/[0.045] bg-white p-3.5 sm:col-span-2 sm:p-4"><Skeleton width="70%" height={12}/><Skeleton width="85%" height={24}/><Skeleton height={12}/></div>)}
        </div>
        <section className="mt-8"><Skeleton width={120} height={25}/><div className="mt-3 space-y-4 rounded-[26px] border border-black/[0.05] bg-white p-5"><Skeleton width="35%" height={12}/><Skeleton width="72%" height={25}/><Skeleton height={54} borderRadius={18}/><Skeleton height={72} borderRadius={18}/><Skeleton height={62} borderRadius={18}/><Skeleton height={44} borderRadius={14}/></div></section>
        <div className="mt-8 grid gap-5 lg:grid-cols-2">{Array.from({ length: 2 }, (_,i) => <div key={i} className="rounded-[26px] bg-white p-5"><Skeleton width="55%" height={22}/><Skeleton count={3} height={43}/></div>)}</div>
      </div>
    </main>
  );
}

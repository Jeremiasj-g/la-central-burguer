import Skeleton from 'react-loading-skeleton';

export function AccessManagementSkeleton() {
  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[23px] bg-[#191b20] px-6 py-7">
        <Skeleton baseColor="#303238" highlightColor="#44464c" width={170} height={13} />
        <Skeleton baseColor="#303238" highlightColor="#44464c" className="mt-4" width={140} height={50} />
        <div className="mt-5 grid grid-cols-3 gap-4 border-t border-white/10 pt-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index}><Skeleton baseColor="#303238" highlightColor="#44464c" height={12} width={65} /><Skeleton baseColor="#303238" highlightColor="#44464c" className="mt-2" height={24} width={36} /></div>
          ))}
        </div>
      </div>
      <div className="mt-8 flex gap-3 border-b border-neutral-200 py-3"><Skeleton width={70} height={16}/><Skeleton width={122} height={16}/></div>
      <div className="flex flex-wrap gap-2"><div className="w-full sm:w-[340px]"><Skeleton height={40} borderRadius={11}/></div>{Array.from({length:2},(_,i)=><div key={i} className="w-[145px] sm:w-[190px]"><Skeleton height={40} borderRadius={11}/></div>)}</div>
      <div className="flex items-center justify-between gap-3"><Skeleton width={155} height={20}/><Skeleton width={160} height={36} borderRadius={11}/></div>
      <div className="overflow-hidden rounded-[20px] border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto"><div className="min-w-[830px]">
          <div className="grid grid-cols-[25%_15%_13%_15%_15%_17%] border-b border-b-[#D1D5DB] bg-[#f8f8f9] py-3.5">{Array.from({length:6},(_,i)=><div key={i} className="px-4"><Skeleton width="70%" height={12}/></div>)}</div>
          {Array.from({length:5},(_,i)=><div key={i} className={`grid grid-cols-[25%_15%_13%_15%_15%_17%] items-center border-b border-neutral-100 py-3.5 ${i%2 ? 'bg-[#F3F4F6]' : 'bg-white'}`}>{Array.from({length:6},(_,j)=><div key={j} className="px-4"><Skeleton width="85%" height={j===5?30:14}/>{j===0?<Skeleton width="70%" height={11}/>:null}</div>)}</div>)}
        </div></div>
      </div>
    </div>
  );
}

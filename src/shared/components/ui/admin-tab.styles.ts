export const adminTabListClass = 'flex flex-wrap gap-1 border-b border-neutral-200';
export const adminTabClass = (active: boolean) => 'border-b-2 px-4 py-3 text-[13px] font-medium transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-central-orange ' +
  (active ? 'border-central-orange text-neutral-900' : 'border-transparent text-neutral-500 hover:text-neutral-900');

import type { LucideIcon } from 'lucide-react';

export function DeliveryEmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description?: string }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center px-4 py-9 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-neutral-100 text-neutral-500"><Icon size={23} strokeWidth={1.6}/></span>
      <h3 className="mt-4 text-[14px] font-medium text-neutral-900">{title}</h3>
      {description ? <p className="mt-1.5 max-w-xs text-[12px] leading-5 text-neutral-500">{description}</p> : null}
    </div>
  );
}

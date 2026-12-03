import { UserRound } from 'lucide-react';

/** Consistent employee identity cell across payroll tables. */
export function StaffEmployeeName({ name }: { name: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2.5 text-[12px] font-medium text-neutral-900">
      <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-neutral-200/80 bg-white text-neutral-500">
        <UserRound size={14} strokeWidth={1.7}/>
      </span>
      <span className="min-w-0 break-words">{name}</span>
    </span>
  );
}

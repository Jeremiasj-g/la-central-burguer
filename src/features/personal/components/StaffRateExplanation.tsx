import { formatCurrency } from '@/shared/utils/format.utils';
import { explainStaffRate, type StaffAttendance, type StaffRateContext } from '../types/staff-payroll.types';

/** A quiet second line, including in printed receipts. */
export function StaffRateExplanation({ attendance, context, snapshot }: {
  attendance?: StaffAttendance;
  context: StaffRateContext;
  snapshot?: number;
}) {
  const detail = explainStaffRate(attendance, context, snapshot);
  if (!detail) return null;
  const adjustment = detail.adjustment;
  return <span className="mt-0.5 block max-w-[36rem] break-words text-[11px] font-normal leading-4 text-neutral-600">
    <span>{detail.reason} · {detail.rule}</span>
    {detail.base !== null && adjustment !== null && adjustment !== 0 ? <span className="block tabular-nums">
      Base {formatCurrency(detail.base)} · {adjustment > 0 ? '+' : '−'}{formatCurrency(Math.abs(adjustment))}
    </span> : null}
  </span>;
}

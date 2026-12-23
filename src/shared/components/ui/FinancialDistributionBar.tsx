import styles from './FinancialDistributionBar.module.css';

interface DistributionSegment {
  key: string;
  label: string;
  amount: number;
  color: string;
}

interface FinancialDistributionBarProps {
  segments: DistributionSegment[];
  total: number;
  formatAmount: (value: number) => string;
  duration?: number;
  showAmounts?: boolean;
}

export function FinancialDistributionBar({
  segments,
  total,
  formatAmount,
  duration = 850,
  showAmounts = false,
}: FinancialDistributionBarProps) {
  if (!Number.isFinite(total) || total <= 0 || !segments.length ||
      segments.some(segment => !Number.isFinite(segment.amount) || segment.amount < 0)) return null;

  const percentage = (amount: number) => amount / total * 100;
  const formatPercentage = (amount: number) => percentage(amount).toLocaleString('es-AR', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  }) + '%';

  return (
    <div className="space-y-2.5">
      <div role="img" aria-label={segments.map(segment => `${segment.label}: ${formatAmount(segment.amount)} (${formatPercentage(segment.amount)})`).join('; ')} className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          key={JSON.stringify([total, segments.map(({ key, amount }) => [key, amount])])}
          className={`flex h-full w-full ${styles.netDistributionFill}`}
          style={{ animationDuration: `${duration}ms` }}
          aria-hidden="true"
        >
          {segments.map(segment => <div key={segment.key} className="h-full" style={{ width: percentage(segment.amount) + '%', backgroundColor: segment.color }}/>)}
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-x-5 gap-y-1.5 text-[11px] text-white/70">
        {segments.map(segment => (
          <span key={segment.key} title={formatAmount(segment.amount)} className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }}/>
            {segment.label}
            {showAmounts && <span className="font-medium tabular-nums text-white/85">{formatAmount(segment.amount)} ·</span>}
            <span className="font-medium tabular-nums text-white/85">{formatPercentage(segment.amount)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

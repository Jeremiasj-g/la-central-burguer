import type { DailyMetric, Stats } from '../types/pedidosya.types';

export interface PedidosYaFinance {
  orders: number;
  known: number;
  delivered: number;
  cancelled: number;
  daily: DailyMetric[];
  gross: number | null;
  net: number | null;
  firstDate: string | null;
}

export const roundMoney = (value: number) => Math.round(value * 100) / 100;

// The official report's net already includes platform fees, taxes and adjustments.
// Never subtract deductions a second time or treat an incomplete report as zero.
export function officialNet(stats: Pick<Stats, 'total' | 'platform_count' | 'platform_income'>): number | null {
  if (!stats.total) return 0;
  return stats.platform_count === stats.total ? stats.platform_income : null;
}

export function combineFinance(parts: Stats[], firstDate: string | null, daily: DailyMetric[] = []): PedidosYaFinance {
  const orders = parts.reduce((sum, part) => sum + part.total, 0);
  const known = parts.reduce((sum, part) => sum + part.platform_count, 0);
  const grossComplete = parts.every(part => part.gross_count === part.delivered && (!part.delivered || part.gross !== null));
  const nets = parts.map(officialNet);
  return {
    orders, known, firstDate, daily,
    delivered: parts.reduce((sum, part) => sum + part.delivered, 0),
    cancelled: parts.reduce((sum, part) => sum + (part.cancelled ?? 0), 0),
    gross: grossComplete ? roundMoney(parts.reduce((sum, part) => sum + (part.gross ?? 0), 0)) : null,
    net: nets.every(value => value !== null) ? roundMoney(nets.reduce<number>((sum, value) => sum + (value ?? 0), 0)) : null,
  };
}

// The existing report RPC limits periods to 367 days. Split non-overlapping
// inclusive dates so historic reports use the same calculation as PedidosYa.
export function financeRanges(from: string, to: string): { from: string; to: string }[] {
  const ranges: { from: string; to: string }[] = [];
  const current = new Date(from + 'T00:00:00Z');
  const end = new Date(to + 'T00:00:00Z');
  while (current <= end) {
    const last = new Date(Math.min(current.getTime() + 366 * 86400000, end.getTime()));
    ranges.push({ from: current.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) });
    current.setTime(last.getTime() + 86400000);
  }
  return ranges;
}

export function combinedFinancialNet(internalNet: number, platformNet: number | null | undefined): number | null {
  return platformNet == null ? null : roundMoney(internalNet + platformNet);
}

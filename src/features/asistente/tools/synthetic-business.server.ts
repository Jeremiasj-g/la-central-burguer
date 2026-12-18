import 'server-only';
import { z } from 'zod';

const DAY_MS = 86_400_000;
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const timestamp = Date.parse(value);
  return value.slice(0, 4)!=='0000' && Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}, 'Fecha ISO inválida');
const periodFields = { from: dateSchema.describe('Fecha inicial inclusiva YYYY-MM-DD'), to: dateSchema.describe('Fecha final inclusiva YYYY-MM-DD') };
const validPeriod = (value: { from: string; to: string }) =>
  value.from <= value.to && (Date.parse(value.to) - Date.parse(value.from)) / DAY_MS < 366;
export const salesSummarySchema = z.object(periodFields).strict().refine(validPeriod, 'Período inválido o superior a 366 días');
export const topCustomersSchema = z.object({
  ...periodFields,
  metric: z.enum(['amount', 'orders']).describe('amount: facturación; orders: cantidad de pedidos'),
  limit: z.number().int().min(1).max(20).describe('Cantidad máxima de clientes'),
}).strict().refine(validPeriod, 'Período inválido o superior a 366 días');

export const SYNTHETIC_SOURCE = 'synthetic-business-v1';
type Order = { customer: number; date: string; cents: number; status: 'completed' | 'cancelled' };
// Fixture aislado: NO representa pedidos, nombres ni criterios contables reales del negocio.
const orders: readonly Order[] = [
  ...Array.from({ length: 12 }, (_, index): Order => ({
    customer: index + 1, date: '2026-12-05', cents: (12 - index) * 1_000_000, status: 'completed',
  })),
  { customer: 1, date: '2026-12-10', cents: 250_000, status: 'completed' },
  { customer: 2, date: '2026-12-12', cents: 500_000, status: 'completed' },
  { customer: 12, date: '2026-12-15', cents: 100_000, status: 'completed' },
  { customer: 12, date: '2026-12-16', cents: 100_000_000, status: 'cancelled' },
  { customer: 3, date: '2026-11-25', cents: 300_000, status: 'completed' },
];

type Period = z.infer<typeof salesSummarySchema>;
function matchingOrders(period: Period) {
  return orders.filter(order => order.status === 'completed' && order.date >= period.from && order.date <= period.to);
}
function metadata(period: Period) {
  return { source: SYNTHETIC_SOURCE, classification: 'synthetic' as const, currency: 'ARS' as const,
    period: { from: period.from, to: period.to }, criteria: 'Solo pedidos ficticios completados; fechas inclusivas.' };
}
export function getSalesSummary(input: Period) {
  const selected = matchingOrders(input);
  return { ...metadata(input), orderCount: selected.length, customerCount: new Set(selected.map(order => order.customer)).size,
    totalAmountArs: selected.reduce((sum, order) => sum + order.cents, 0) / 100 };
}
export function getTopCustomers(input: z.infer<typeof topCustomersSchema>) {
  const groups = new Map<number, { cents: number; orderCount: number }>();
  for (const order of matchingOrders(input)) {
    const group = groups.get(order.customer) ?? { cents: 0, orderCount: 0 };
    group.cents += order.cents;
    group.orderCount++;
    groups.set(order.customer, group);
  }
  const ranked = [...groups].sort(([idA, a], [idB, b]) =>
    (input.metric === 'amount' ? b.cents - a.cents : b.orderCount - a.orderCount) || idA - idB);
  return { ...metadata(input), metric: input.metric, limit: input.limit, matchingCustomers: ranked.length,
    rows: ranked.slice(0, input.limit).map(([id, group]) => ({
      customer: 'Cliente ficticio ' + String(id).padStart(2, '0'), amountArs: group.cents / 100, orderCount: group.orderCount,
    })) };
}

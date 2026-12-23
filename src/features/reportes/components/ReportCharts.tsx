'use client';

import { useMemo } from 'react';
import { ChartSkeleton } from '@/features/dashboard/components/ChartSkeleton';
import { DeliveryMethodChart } from '@/features/dashboard/components/DeliveryMethodChart';
import { PaymentMethodsChart } from '@/features/dashboard/components/PaymentMethodsChart';
import { RevenueAreaChart } from '@/features/dashboard/components/RevenueAreaChart';
import { SalesByCategoryChart } from '@/features/dashboard/components/SalesByCategoryChart';
import { SalesByHourChart } from '@/features/dashboard/components/SalesByHourChart';
import { SalesLineChart } from '@/features/dashboard/components/SalesLineChart';
import { TopProductsBarChart } from '@/features/dashboard/components/TopProductsBarChart';
import { TopPromotionsBarChart } from '@/features/dashboard/components/TopPromotionsBarChart';
import type { ReportDataset, ReportFilters } from '../types/reporte.types';
import { buildReportChartData, getGranularityLabel } from '../utils/report-charts.utils';

interface ReportChartsProps {
  dataset: ReportDataset;
  filters: ReportFilters;
  periodLabel: string;
  isLoading?: boolean;
}

export function ReportCharts({
  dataset,
  filters,
  periodLabel,
  isLoading = false,
}: ReportChartsProps) {
  const charts = useMemo(
    () => buildReportChartData(dataset, filters),
    [dataset, filters],
  );

  const incompleteGross = (dataset.pedidosYaFinance?.orders??0)>0 && dataset.pedidosYaFinance?.gross===null;
  const granularityLabel = getGranularityLabel(charts.granularity);
  const timelinePeriodLabel = `${periodLabel} · agrupado por ${granularityLabel}`;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-6 xl:grid-cols-2">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
        <div className="grid gap-6 xl:grid-cols-3">
          <ChartSkeleton />
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
        <div className="grid gap-6 xl:grid-cols-3">
          <ChartSkeleton />
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      </div>
    );
  }

  return (
    <section aria-label="Gráficos de actividad comercial">
      {incompleteGross?<div role="status" className="rounded-xl border border-neutral-200 bg-white p-5 text-sm text-neutral-600">No se muestran los gráficos de facturación: faltan importes brutos de PedidosYa.</div>:<div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <SalesLineChart data={charts.salesEvolution} periodLabel={timelinePeriodLabel} />
        <RevenueAreaChart
          data={charts.revenueByDay}
          periodLabel={timelinePeriodLabel}
          title={`Facturación bruta por ${granularityLabel}`}
        />
      </div>}

      <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-3">
        <TopProductsBarChart data={charts.topProducts} periodLabel={periodLabel} />
        <SalesByCategoryChart data={charts.salesByCategory} periodLabel={periodLabel} />
        <PaymentMethodsChart data={charts.paymentMethods} periodLabel={periodLabel+' · pedidos internos'} />
      </div>

      <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-3">
        <DeliveryMethodChart data={charts.deliveryMethods} periodLabel={periodLabel+' · pedidos internos'} />
        <TopPromotionsBarChart data={charts.topPromotions} periodLabel={periodLabel} />
        <SalesByHourChart data={charts.salesByHour} periodLabel={periodLabel+' · pedidos internos'} />
      </div>
    </section>
  );
}

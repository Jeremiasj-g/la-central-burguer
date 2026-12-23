'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Banknote,
  ArrowLeftRight,
  BarChart3,
  ArrowUpRight,
  CircleDollarSign,
  Download,
  PackageCheck,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
  Table2,
  TrendingUp,
  Truck,
  WalletCards,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { adminTabClass, adminTabListClass } from '@/shared/components/ui/admin-tab.styles';
import { AnimatedValue } from '@/shared/components/ui/AnimatedValue';
import styles from './ReportesAdminPage.module.css';
import { Button } from '@/shared/components/ui/Button';
import { useBusinessConfig } from '@/features/configuracion/hooks/useBusinessConfig';
import { ReportCharts } from '../components/ReportCharts';
import { ReportExportDialog, type ReportExportMode } from '../components/ReportExportDialog';
import { ReportFilters } from '../components/ReportFilters';
import { ReportTables } from '../components/ReportTables';
import { ProductMarginReport } from '../components/ProductMarginReport';
import { analyzeProductMargins } from '../utils/product-margin.utils';
import { useReportes } from '../hooks/useReportes';
import { getCompleteReportData, getReportOrdersPage, getConfirmedPaymentCollections } from '../services/reportes.service';
import type {
  ReportDatePreset,
  ReportFilters as ReportFilterState,
  ReportGroupBy,
  ReportOrder,
  ReportDetailSort,
  ReportDetailColumn,
  ReportTableView,
} from '../types/reporte.types';
import {
  formatCurrency,
  formatDateInput,
  formatNumber,
  formatOrderSource,
  formatReportDate,
  getPresetRange,
  getReportSummary,
  groupReport,
  getNetSourceSegments,
} from '../utils/reportes.utils';
import { combinedFinancialNet, type PedidosYaFinance } from '@/features/pedidosya/utils/pedidosya-finance.utils';
import { reportRange } from '../utils/report-dates.utils';
import { exportRawDataToExcel, exportReportToExcel, exportProductMarginsToExcel } from '../utils/xlsx-export.utils';

function createDefaultFilters(): ReportFilterState {
  return {
    ...getPresetRange('thisMonth'),
    allTime: false,
    status: 'valid',
    paymentMethod: 'all',
    deliveryMethod: 'all',
    source: 'all',
    search: '',
  };
}

const REPORT_ANIMATION_MS = 850;
const financialCurrency = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 });

function FinancialOverview({
  grossRevenue,
  netRevenue,
  deliveryRevenue,
  settledDeliveryCommission,
  periodLabel,
  cancelledCount,
  cancelledAmount,
  cancellationsLoading,
  pedidosYaFinance,
  netSegments,
}: {
  grossRevenue: number;
  netRevenue: number;
  deliveryRevenue: number;
  settledDeliveryCommission: number;
  periodLabel: string;
  cancelledCount: number;
  cancelledAmount: number;
  cancellationsLoading: boolean;
  pedidosYaFinance: PedidosYaFinance | undefined;
  netSegments: ReturnType<typeof getNetSourceSegments>;
}) {
  const productRevenue = grossRevenue - deliveryRevenue;
  const platformNet = pedidosYaFinance?.net;
  const combinedNet = combinedFinancialNet(netRevenue, platformNet);
  const colors: Record<string,string>={web:'#7890a8',admin:'#dca75d',import:'#a998ca',pedidosya:'#EC0050'};
  const showDistribution=combinedNet!==null&&combinedNet>0&&netSegments.length>0&&netSegments.every(segment=>segment.amount>=0);
  const percentage=(value:number)=>combinedNet&&combinedNet>0?value/combinedNet*100:0;

  return (
    <section aria-label="Balance de facturación" className="relative flex min-w-0 flex-col overflow-hidden rounded-[24px] bg-[#191b20] p-5 text-white shadow-soft sm:p-7 lg:min-h-[340px]">
      <div className="pointer-events-none absolute -right-16 -top-20 h-60 w-60 rounded-full bg-central-orange/10 blur-[60px]" aria-hidden="true" />
      <div className="relative flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-white/45">Balance comercial</p>
          <p className="mt-1 max-w-lg truncate text-xs text-white/55" title={periodLabel}>{periodLabel}</p>
        </div>
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] border border-white/10 bg-white/[.08] text-white/85">
          <CircleDollarSign size={20} strokeWidth={1.7} />
        </div>
      </div>

      <div className="relative mt-8 min-w-0">
        <p className="text-[13px] font-medium text-white/65">Facturación bruta interna</p>
        <p className="mt-2 break-words text-[clamp(2.45rem,5vw,4.15rem)] font-semibold leading-none tracking-[-.06em] [font-variant-numeric:tabular-nums]">
          <AnimatedValue value={grossRevenue} formatter={formatCurrency} duration={REPORT_ANIMATION_MS} />
        </p>
        <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-white/50">
          <ArrowUpRight size={13} className="text-central-orange" />
          Ventas válidas del período seleccionado
        </p>
      </div>

      <div className="relative mt-8 grid min-w-0 grid-cols-1 gap-5 border-t border-white/10 pt-5 sm:grid-cols-2 lg:mt-auto lg:pt-6">
        <div className="min-w-0">
          <p className="text-[11px] text-white/50">Neto interno tras comisiones de delivery</p>
          <p className="mt-1.5 break-words text-[clamp(1.55rem,2.5vw,2.1rem)] font-semibold leading-tight tracking-[-.045em] text-[#c7f0d7] [font-variant-numeric:tabular-nums]">
            <AnimatedValue value={netRevenue} formatter={formatCurrency} duration={REPORT_ANIMATION_MS} />
          </p>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:border-l sm:border-t-0 sm:py-1 sm:pl-5">
          <div className="min-w-0">
            <p className="text-[11px] text-white/50">Productos</p>
            <p className="mt-1 break-words text-[15px] font-semibold tracking-tight [font-variant-numeric:tabular-nums]">{formatCurrency(productRevenue)}</p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-white/50">Envíos</p>
            <p className="mt-1 break-words text-[15px] font-semibold tracking-tight [font-variant-numeric:tabular-nums]">{formatCurrency(deliveryRevenue)}</p>
          </div>
        </div>
      </div>
      <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
        <span className="inline-flex items-center gap-2 text-[11px] text-white/60"><Ban size={14} className="text-amber-300" /> Pedidos cancelados internos</span>
        <span className="text-right text-[12px] font-semibold tabular-nums text-amber-200">{cancellationsLoading ? '—' : `${formatNumber(cancelledCount)} · ${formatCurrency(cancelledAmount)}`}</span>
      </div>
      <div className="relative mt-4 border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-white/65">Ingreso neto final de PedidosYa</span><span className="text-sm font-semibold tabular-nums">{platformNet == null ? '—' : <AnimatedValue value={platformNet} formatter={value => financialCurrency.format(value)} duration={REPORT_ANIMATION_MS} />}</span></div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium text-white/85">Ingreso neto acumulado</span><span className="text-2xl font-semibold text-[#c7f0d7] tabular-nums">{combinedNet === null ? '—' : <AnimatedValue value={combinedNet} formatter={value => financialCurrency.format(value)} duration={REPORT_ANIMATION_MS} />}</span></div>
        {showDistribution&&<div className="mt-4 space-y-2.5">
          <div role="img" aria-label={netSegments.map(segment=>segment.label+': '+financialCurrency.format(segment.amount)+' ('+percentage(segment.amount).toFixed(1)+'%)').join('; ')} className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              key={JSON.stringify(netSegments.map(({ key, amount }) => [key, amount]))}
              className={`flex h-full w-full ${styles.netDistributionFill}`}
              style={{ animationDuration: `${REPORT_ANIMATION_MS}ms` }}
              aria-hidden="true"
            >
              {netSegments.map(segment=><div key={segment.key} className="h-full" style={{width:percentage(segment.amount)+'%',backgroundColor:colors[segment.key]??'#9ca3af'}}/>)}
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-x-5 gap-y-1.5 text-[11px] text-white/70">
            {netSegments.map(segment=><span key={segment.key} title={financialCurrency.format(segment.amount)} className="inline-flex min-w-0 items-center gap-1.5"><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{backgroundColor:colors[segment.key]??'#9ca3af'}}/>{segment.label} <span className="font-medium tabular-nums text-white/85">{percentage(segment.amount).toLocaleString('es-AR',{maximumFractionDigits:1,minimumFractionDigits:1})}%</span></span>)}
          </div>
        </div>}
        {combinedNet!==null&&netSegments.some(segment=>segment.amount<0)&&<p className="mt-3 text-xs text-white/60">Hay ajustes netos negativos; no se representa una distribución porcentual.</p>}
        {pedidosYaFinance && platformNet===null && <p role="alert" className="mt-2 text-xs text-amber-200">Faltan importes netos de PedidosYa; no se presenta un total incompleto.</p>}
        <p className="mt-2 text-[11px] text-white/55">Neto interno tras las comisiones ya liquidadas ({formatCurrency(settledDeliveryCommission)}) más el neto del Excel de PedidosYa, incluidos los ajustes por cancelaciones. No descuenta costos de elaboración ni confirma depósitos.</p>
      </div>
    </section>
  );
}

const metricStripClass = 'grid min-w-0 overflow-hidden rounded-[20px] border border-neutral-200/80 bg-white shadow-[0_8px_30px_-24px_rgba(20,20,20,.35)]';

function MetricCard({ label, value, detail, icon: Icon, formatter }: {
  label: string;
  value: number | null;
  detail: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  formatter: (value: number) => string;
}) {
  return (
    <article className="min-w-0 border-b border-neutral-100 px-4 py-4 last:border-b-0 sm:px-5 lg:border-b-0 lg:border-r lg:border-neutral-100 lg:last:border-r-0">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-[#f6f6f7] text-neutral-500"><Icon size={14} /></span>
        <p className="min-w-0 text-[11px] font-medium leading-4 text-neutral-500">{label}</p>
      </div>
      <p className="mt-3 break-words text-[clamp(1.25rem,1.8vw,1.7rem)] font-semibold leading-tight tracking-[-.045em] text-neutral-900 [font-variant-numeric:tabular-nums]">
        {value === null ? '—' : <AnimatedValue value={value} formatter={formatter} duration={REPORT_ANIMATION_MS} />}
      </p>
      <p className="mt-1 text-[11px] leading-4 text-neutral-400">{detail}</p>
    </article>
  );
}

function getEarliestOrderDate(orders: { createdAt: string }[]) {
  if (!orders.length) return null;
  return orders.reduce((current, order) => {
    const candidate = new Date(order.createdAt);
    return candidate < current ? candidate : current;
  }, new Date(orders[0].createdAt));
}

export function ReportesAdminPage() {
  const initial = useMemo(() => createDefaultFilters(), []);
  const [preset, setPreset] = useState<ReportDatePreset>('thisMonth');
  const [draftFilters, setDraftFilters] = useState<ReportFilterState>(initial);
  const [appliedFilters, setAppliedFilters] = useState<ReportFilterState>(initial);
  const [groupBy, setGroupBy] = useState<ReportGroupBy>('day');
  const [analysisView, setAnalysisView] = useState<'tables' | 'charts' | 'profit'>('charts');
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportingMode, setExportingMode] = useState<ReportExportMode | null>(null);
  const [detailOrders, setDetailOrders] = useState<ReportOrder[]>([]);
  const [detailPage, setDetailPage] = useState(1);
  const [detailTotal, setDetailTotal] = useState(0);
  const [tableView,setTableView]=useState<ReportTableView>('consolidated');
  const [detailSort,setDetailSort]=useState<ReportDetailSort>({column:'created_at',descending:true});
  const [detailLoadedKey,setDetailLoadedKey]=useState('');
  const [detailFailure,setDetailFailure]=useState<{key:string;message:string}|null>(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const detailKey=JSON.stringify([appliedFilters,detailPage,detailSort,detailRevision]);
  const detailError=detailFailure?.key===detailKey?detailFailure.message:null;
  const detailLoading=detailLoadedKey!==detailKey&&!detailError;
  const handleDetailSort=(column:ReportDetailColumn)=>{setDetailSort(old=>({column,descending:old.column===column?!old.descending:!['order_code','source','customer_name','delivery_method','payment_method','status'].includes(column)}));setDetailPage(1);};
  const [collections, setCollections] = useState<Awaited<ReturnType<typeof getConfirmedPaymentCollections>> | null>(null);
  const { config } = useBusinessConfig();
  const { data, isLoading, error, lastLoadedAt, refresh, isCurrent } = useReportes(appliedFilters);
  const cancellationFilters = useMemo(() => ({ ...appliedFilters, status: 'cancelado' as const }), [appliedFilters]);
  const { data: cancelledData, isLoading: cancellationsLoading, refresh: refreshCancelled } = useReportes(cancellationFilters);
  const cancelledOrders = useMemo(() => cancelledData.orders.filter((order) => appliedFilters.source === 'all' || order.source === appliedFilters.source), [cancelledData.orders, appliedFilters.source]);
  const cancelledAmount = useMemo(() => cancelledOrders.reduce((sum, order) => sum + order.total, 0), [cancelledOrders]);
  const filteredData = useMemo(() => {
    const source = appliedFilters.source ?? 'all';
    if (source === 'all') return data;
    const orders = data.orders.filter((order) => order.source === source);
    const orderIds = new Set(orders.map((order) => order.id));
    return {
      ...data,
      orders,
      items: data.items.filter((item) => orderIds.has(item.orderId)),
      settledDeliveryCommissions: data.settledDeliveryCommissions.filter((commission) => orderIds.has(commission.orderId)),
    };
  }, [data, appliedFilters.source]);
  const summary = useMemo(() => getReportSummary(filteredData), [filteredData]);
  const marginAnalysis = useMemo(() => analyzeProductMargins(filteredData), [filteredData]);
  const groups = useMemo(() => groupReport(filteredData, groupBy), [filteredData, groupBy]);
  const earliestOrderDate = useMemo(() => getEarliestOrderDate(filteredData.orders), [filteredData.orders]);

  useEffect(() => {
    if(analysisView!=='tables'||tableView!=='detail'||detailLoadedKey===detailKey)return;
    let active = true;

    getReportOrdersPage(appliedFilters, detailPage, 10,detailSort)
      .then((result) => {
        if (!active) return;
        setDetailOrders(result.orders);
        setDetailTotal(result.total);
        setDetailLoadedKey(detailKey);
        setDetailFailure(null);

        const maxPage = Math.max(1, Math.ceil(result.total / result.pageSize));
        if (detailPage > maxPage) setDetailPage(maxPage);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setDetailFailure({key:detailKey,message:caught instanceof Error?caught.message:'No se pudo cargar el detalle.'});
      });

    return () => {
      active = false;
    };
  }, [appliedFilters,detailPage,detailSort,detailKey,detailLoadedKey,analysisView,tableView]);

  useEffect(() => {
    let active = true;
    setCollections(null);
    getConfirmedPaymentCollections(appliedFilters)
      .then(value => { if (active) setCollections(value); })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : 'No se pudieron consultar los cobros.'); });
    return () => { active = false; };
  }, [appliedFilters, detailRevision]);

  function handlePresetChange(nextPreset: ReportDatePreset) {
    setPreset(nextPreset);
    if (nextPreset === 'allTime') { setDraftFilters((current) => ({ ...current, allTime: true })); return; }
    if (nextPreset !== 'custom') { setDraftFilters((current) => ({ ...current, ...getPresetRange(nextPreset), allTime: false })); return; }
    setDraftFilters((current) => ({ ...current, allTime: false }));
  }

  function handleDraftChange(next: ReportFilterState) {
    if (next.from !== draftFilters.from || next.to !== draftFilters.to || (draftFilters.allTime && !next.allTime)) setPreset('custom');
    setDraftFilters(next);
  }

  function applyFilters() {
    try {if(!draftFilters.allTime)reportRange(draftFilters.from,draftFilters.to);} catch(error){return void toast.warning(error instanceof Error?error.message:'Seleccioná un período válido.');}
    if(JSON.stringify(draftFilters)===JSON.stringify(appliedFilters))return;
    setDetailPage(1);
    setAppliedFilters({ ...draftFilters });
  }

  function resetFilters() {
    const next = createDefaultFilters();
    setPreset('thisMonth');
    setDraftFilters(next);
    setAppliedFilters(next);
    setGroupBy('day');
    setDetailPage(1);
  }

  function refreshAll() {
    refresh();
    refreshCancelled();
    setDetailRevision((value) => value + 1);
  }

  async function handleExport(mode: ReportExportMode) {
    if (mode !== 'raw' && (!isCurrent || isLoading || error)) return void toast.warning('Actualizá el reporte antes de exportar.');
    if (mode !== 'raw' && !filteredData.orders.length && (mode !== 'analytical' || !filteredData.pedidosYaFinance?.orders)) return void toast.info('No hay datos para exportar con los filtros seleccionados.');
    setExportingMode(mode);
    try {
      if (mode === 'raw') {
        const completeData = await getCompleteReportData();
        if (!completeData.orders.length) return void toast.info('Todavía no hay información histórica para exportar.');
        exportRawDataToExcel({
          dataset: { ...completeData, orders: completeData.orders.map((order) => ({ ...order, source: formatOrderSource(order.source) })) },
          businessName: config?.businessName ?? 'La Central Burger',
        });
        toast.success('Base cruda completa generada correctamente.');
        setExportDialogOpen(false);
        return;
      }
      const firstDates = [earliestOrderDate ? formatDateInput(earliestOrderDate) : null, filteredData.pedidosYaFinance?.firstDate].filter((date): date is string => !!date).sort();
      const exportFilters = appliedFilters.allTime && firstDates.length ? { ...appliedFilters, from: firstDates[0], to: formatDateInput(new Date()) } : appliedFilters;
      if (mode === 'margins') {
        exportProductMarginsToExcel({ dataset: filteredData, filters: exportFilters, businessName: config?.businessName ?? 'La Central Burger' });
      } else {
        exportReportToExcel({ dataset: filteredData, filters: exportFilters, groupBy, businessName: config?.businessName ?? 'La Central Burger' });
      }
      toast.success('Reporte Excel generado correctamente.');
      setExportDialogOpen(false);
    } catch (caught: unknown) {
      toast.error(caught instanceof Error ? caught.message : 'No se pudo exportar el reporte.');
    } finally {
      setExportingMode(null);
    }
  }

  const periodDescription = appliedFilters.allTime
    ? 'Histórico completo · todos los períodos registrados'
    : `Período aplicado: ${formatReportDate(`${appliedFilters.from}T12:00:00`)} al ${formatReportDate(`${appliedFilters.to}T12:00:00`)}`;

  const hasPendingChanges = JSON.stringify(draftFilters) !== JSON.stringify(appliedFilters);

  return (
    <div className="min-w-0 pb-8">
      <div className="mb-5 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-.045em] text-neutral-950 sm:text-[34px]">Finanzas y movimientos</h1>

        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={refreshAll}
            disabled={isLoading || (analysisView==='tables' && tableView==='detail' && detailLoading)}
            className="!h-9 !rounded-[11px] !border-neutral-200 !px-3 !text-[12px] !font-semibold !shadow-none"
            title="Actualizar información"
          >
            <RefreshCw size={14} className={isLoading || (analysisView==='tables' && tableView==='detail' && detailLoading) ? 'motion-safe:animate-spin' : ''} />
            Actualizar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setExportDialogOpen(true)}
            disabled={isLoading || !isCurrent || Boolean(error) || exportingMode !== null}
            className="!h-9 !rounded-[11px] !bg-[#188650] !px-3.5 !text-[12px] !font-semibold !text-white !shadow-[0_3px_10px_rgba(24,134,80,.14)] transition-[background-color,box-shadow,transform] duration-200 hover:!bg-[#136d41] hover:!shadow-[0_4px_13px_rgba(24,134,80,.18)] focus:!ring-[#188650]/30 active:scale-[.98]"
          >
            <Download size={14} />
            {exportingMode ? 'Generando…' : 'Exportar Excel'}
          </Button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{error} Los datos anteriores pueden estar desactualizados. Presioná Actualizar para reintentar.</div>
      ) : null}

      <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(290px,1fr)]">
        <FinancialOverview
          grossRevenue={summary.grossRevenue}
          netRevenue={summary.netRevenue}
          deliveryRevenue={summary.deliveryRevenue}
          settledDeliveryCommission={summary.settledDeliveryCommission}
          periodLabel={periodDescription}
          cancelledCount={cancelledOrders.length}
          cancelledAmount={cancelledAmount}
          cancellationsLoading={cancellationsLoading}
          pedidosYaFinance={isCurrent && !error ? filteredData.pedidosYaFinance : undefined}
          netSegments={isCurrent && !error ? getNetSourceSegments(filteredData) : []}
        />
        <ReportFilters
          filters={draftFilters}
          preset={preset}
          isLoading={isLoading}
          hasPendingChanges={hasPendingChanges}
          onPresetChange={handlePresetChange}
          onChange={handleDraftChange}
          onApply={applyFilters}
          onReset={resetFilters}
        />
      </div>

      <div role="status" className="mt-3 flex min-w-0 flex-wrap items-center justify-end gap-1.5 text-[11px] text-neutral-400">
        <span className={'h-1.5 w-1.5 rounded-full '+(error?'bg-red-500':isLoading?'bg-amber-500':'bg-emerald-500/70')} />
        {error?'Información desactualizada':isLoading?'Actualizando información…':lastLoadedAt
          ? `Datos actualizados a las ${lastLoadedAt.toLocaleTimeString('es-AR', { timeZone:'America/Argentina/Buenos_Aires',hour: '2-digit', minute: '2-digit' })}`
          : 'Preparando información…'}
      </div>

      <section aria-label="Indicadores del período" className={metricStripClass+' mt-5 lg:grid-cols-3 2xl:grid-cols-6'}>
        <MetricCard label="Pedidos internos válidos" value={summary.validOrders} detail={`${formatNumber(summary.totalOrders)} seleccionados`} icon={ShoppingBag} formatter={formatNumber} />
        <MetricCard label="Ticket promedio" value={summary.averageTicket} detail="Por pedido válido" icon={ReceiptText} formatter={formatCurrency} />
        <MetricCard label="Unidades internas vendidas" value={summary.unitsSold} detail="Productos vendidos" icon={PackageCheck} formatter={formatNumber} />
        <MetricCard label="Delivery cobrado" value={summary.deliveryRevenue} detail="Incluido en facturación" icon={Truck} formatter={formatCurrency} />
        <MetricCard label="Comisiones liquidadas" value={summary.settledDeliveryCommission} detail="Marcadas como pagadas" icon={WalletCards} formatter={formatCurrency} />
        <MetricCard label="Cancelaciones internas" value={summary.cancelledOrders} detail={`${(summary.cancellationRate * 100).toFixed(1)}% de los pedidos`} icon={Ban} formatter={formatNumber} />
      </section>

      <section aria-label="Cobros confirmados" className="mt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-[17px] font-semibold tracking-tight text-neutral-900">Cobros efectivamente registrados</h2>
          <span className="text-[11px] text-neutral-500">Por fecha del cobro o reintegro, no del pedido</span>
        </div>
        <div className={metricStripClass+' mt-3 lg:grid-cols-3'}>
          <MetricCard label="Efectivo confirmado" value={collections?.cash ?? null} detail="Movimientos verificados" icon={Banknote} formatter={formatCurrency} />
          <MetricCard label="Transferencias confirmadas" value={collections?.transfer ?? null} detail="Movimientos verificados" icon={ArrowLeftRight} formatter={formatCurrency} />
          <MetricCard label="Cobros netos registrados" value={collections?.total ?? null} detail="Cobros menos reintegros y correcciones" icon={WalletCards} formatter={formatCurrency} />
        </div>
        <p className="mt-2 text-[11px] leading-5 text-neutral-400">Solo movimientos verificados: {collections ? `${collections.payments} cobros, ${collections.refunds} reintegros y ${collections.reversals} correcciones` : 'cargando…'}. No se consideran cobrados automáticamente los pedidos históricos.</p>
      </section>

      <section className="mb-5 mt-9 flex min-w-0 flex-col gap-2">
        <div className="min-w-0">
          <h2 className="text-[21px] font-semibold tracking-[-.035em] text-neutral-950">Análisis de ventas</h2>
          <p className="mt-1 text-xs text-neutral-500">El consolidado incluye PedidosYa. Los análisis por producto, promociones y rentabilidad corresponden únicamente al catálogo interno.</p>

        </div>
        <div role="tablist" aria-label="Vistas del análisis" className={adminTabListClass+' justify-start'}>
          <button
            type="button"
            id="reports-tab-charts"
            role="tab"
            aria-selected={analysisView === 'charts'}
            aria-controls="reports-panel-charts"
            onClick={() => setAnalysisView('charts')}
            className={adminTabClass(analysisView === 'charts')+' inline-flex items-center gap-2 focus-visible:outline-offset-[-3px]'}
          >
            <BarChart3 size={15} />
            Gráficos
          </button>
          <button
            type="button"
            id="reports-tab-tables"
            role="tab"
            aria-selected={analysisView === 'tables'}
            aria-controls="reports-panel-tables"
            onClick={() => setAnalysisView('tables')}
            className={adminTabClass(analysisView === 'tables')+' inline-flex items-center gap-2 focus-visible:outline-offset-[-3px]'}
          >
            <Table2 size={15} />
            Tablas
          </button>
          <button
            type="button"
            id="reports-tab-profit"
            role="tab"
            aria-selected={analysisView === 'profit'}
            aria-controls="reports-panel-profit"
            onClick={() => setAnalysisView('profit')}
            className={adminTabClass(analysisView === 'profit')+' inline-flex items-center gap-2 focus-visible:outline-offset-[-3px]'}
          >
            <TrendingUp size={15} />
            Rentabilidad
          </button>
        </div>
      </section>

      {
        <div id="reports-panel-tables" role="tabpanel" aria-labelledby="reports-tab-tables" hidden={analysisView!=='tables'}>
          {<ReportTables view={tableView} onViewChange={setTableView} detailSort={detailSort} onDetailSort={handleDetailSort} detailError={detailError} onRetryDetail={()=>setDetailRevision(v=>v+1)} dataset={filteredData} filters={appliedFilters} groups={groups} groupBy={groupBy} onGroupByChange={setGroupBy} detailOrders={detailOrders} detailTotal={detailTotal} detailPage={detailPage} detailLoading={detailLoading || isLoading} isLoading={isLoading} onDetailPageChange={setDetailPage} />}
        </div>
      }

      {analysisView === 'charts' ? (
        <div id="reports-panel-charts" role="tabpanel" aria-labelledby="reports-tab-charts">
          <ReportCharts dataset={filteredData} filters={appliedFilters} periodLabel={periodDescription} isLoading={isLoading} />
        </div>
      ) : null}

      <div id="reports-panel-profit" role="tabpanel" aria-labelledby="reports-tab-profit" hidden={analysisView !== 'profit'}>
        <ProductMarginReport analysis={marginAnalysis} isLoading={isLoading} />
      </div>

      <ReportExportDialog
        open={exportDialogOpen}
        hasFilteredData={isCurrent && !error && Boolean(filteredData.orders.length || filteredData.pedidosYaFinance?.orders)}
        hasMarginData={Boolean(filteredData.orders.length)}
        exportingMode={exportingMode}
        onClose={() => { if (!exportingMode) setExportDialogOpen(false); }}
        onExport={(mode) => void handleExport(mode)}
      />
    </div>
  );
}

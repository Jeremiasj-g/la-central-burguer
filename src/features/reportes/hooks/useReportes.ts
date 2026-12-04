'use client';

import { useCallback, useEffect, useState } from 'react';
import { getReportData } from '../services/reportes.service';
import type { ReportDataset, ReportFilters } from '../types/reporte.types';

const EMPTY_DATASET: ReportDataset = { orders: [], items: [], settledDeliveryCommissions: [] };

export function useReportes(filters: ReportFilters) {
  const [data, setData] = useState<ReportDataset>(EMPTY_DATASET);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [revision, setRevision] = useState(0);
  const requestKey=JSON.stringify([filters,revision]);
  const [loadedKey,setLoadedKey]=useState('');
  const [failedKey,setFailedKey]=useState('');

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    getReportData(filters)
      .then((result) => {
        if (!active) return;
        setData(result);
        setLoadedKey(requestKey);
        setFailedKey('');
        setLastLoadedAt(new Date());
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setFailedKey(requestKey);
        setError(caught instanceof Error ? caught.message : 'No se pudo generar el reporte.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters, revision, requestKey]);

  return { data, isLoading: isLoading || (loadedKey!==requestKey && failedKey!==requestKey), error, lastLoadedAt, refresh, isCurrent:loadedKey===requestKey };
}

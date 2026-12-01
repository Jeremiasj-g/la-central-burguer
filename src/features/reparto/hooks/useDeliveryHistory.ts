'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getDeliveryHistoryPage, subscribeToDeliveryOrders } from '../services/delivery-admin.service';
import type { DeliveryHistoryItem } from '../types/delivery-management.types';
import { DEFAULT_HISTORY_FILTERS, type DeliveryHistoryFilters } from '../types/delivery-history-filters.types';

export function useDeliveryHistory(active: boolean) {
  const [selection, setSelection] = useState({ page: 1, filters: DEFAULT_HISTORY_FILTERS });
  const { page, filters } = selection;
  const [rows, setRows] = useState<DeliveryHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadedSelection, setLoadedSelection] = useState<typeof selection | null>(null);
  const sequence = useRef(0);

  const reload = useCallback(async (background = false) => {
    if (!active) return;
    const request = ++sequence.current;
    if (!background) setLoading(true);
    setError(null);
    try {
      const result = await getDeliveryHistoryPage({ page, pageSize: 10, filters });
      if (request !== sequence.current) return;
      setTotal(result.total);
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
      if (page > lastPage) {
        setSelection((current) => current === selection ? { ...current, page: lastPage } : current);
        return;
      }
      setRows(result.rows);
      setLoadedSelection(selection);
    } catch (err) {
      if (request !== sequence.current) return;
      setLoadedSelection(selection);
      setError(err instanceof Error ? err.message : 'No se pudo cargar el historial.');
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [active, page, filters, selection]);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => void reload(), 250);
    const unsubscribe = subscribeToDeliveryOrders(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(true), 250);
    });
    return () => {
      sequence.current += 1;
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [active, reload]);

  function setFilters(next: DeliveryHistoryFilters) {
    sequence.current += 1;
    setSelection({ page: 1, filters: next });
  }
  function setPage(next: number) {
    if (next === page) return;
    sequence.current += 1;
    setSelection((current) => ({ ...current, page: next }));
  }
  return { rows, total, page, filters, loading: loading || loadedSelection !== selection, error, reload, setFilters, setPage };
}

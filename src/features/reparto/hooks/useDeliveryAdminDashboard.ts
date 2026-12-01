'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { getDeliveryAdminDashboard, subscribeToDeliveryOrders } from '../services/delivery-admin.service';
import type { DeliveryAdminDashboard } from '../types/delivery-management.types';

const EMPTY: DeliveryAdminDashboard = {
  summary: { unassignedOrders: 0, activeAssignments: 0, activeDrivers: 0, pendingCommission: 0, cashPending: 0 },
  drivers: [],
  unassignedOrders: [],
  assignments: [],
  settlements: [],
};

export function useDeliveryAdminDashboard(includeSettlements: boolean) {
  const [data, setData] = useState<DeliveryAdminDashboard>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const dashboardRequest = useRef(0);
  const [settlementsReady, setSettlementsReady] = useState(false);
  const [settlementsError, setSettlementsError] = useState<string | null>(null);
  const scopeRef = useRef(includeSettlements);
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  const load = useCallback(async (background = false) => {
    const request = ++dashboardRequest.current;
    const includeSettlements = scopeRef.current;
    background ? setRefreshing(true) : setLoading(true);
    if (includeSettlements) setSettlementsError(null);
    else setSettlementsReady(false);
    try {
      const next = await getDeliveryAdminDashboard(includeSettlements);
      if (request !== dashboardRequest.current) return;
      setData(next);
      setHasLoaded(true);
      setError(null);
      setSettlementsReady(includeSettlements);
    } catch (error) {
      if (request !== dashboardRequest.current) return;
      const message = error instanceof Error ? error.message : 'No se pudo cargar el módulo de delivery.';
      setError(message);
      if (includeSettlements) setSettlementsError(message);
      toast.error(message);
    } finally {
      if (request === dashboardRequest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);


  useEffect(() => {
    scopeRef.current = includeSettlements;
    void load(true);
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToDeliveryOrders(() => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => void load(true), 150);
    });

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      dashboardRequest.current += 1;
      unsubscribe();
    };
  }, [load, includeSettlements]);

  return { data, setData, loading, refreshing, settlementsReady, settlementsError, error, hasLoaded, load };
}

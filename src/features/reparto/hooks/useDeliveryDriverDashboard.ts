'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import { ROUTES } from '@/shared/constants/routes';
import { getDeliveryDriverDashboard, isDeliveryDriverLoggedIn, showLocalDeliveryAssignmentNotification, subscribeToDriverDeliveries } from '../services/delivery-driver.service';
import type { DeliveryDriverDashboard } from '../types/delivery-management.types';

export function useDeliveryDriverDashboard() {
  const router = useRouter();
  const [data, setData] = useState<DeliveryDriverDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const knownAssignmentIds = useRef<Set<string>>(new Set());
  const assignmentsInitialized = useRef(false);
  const quietSyncInFlight = useRef(false);
  const foregroundInFlight = useRef(false);
  const sequence = useRef(0);

  const load = useCallback(async (
    background = false,
    detectNewAssignments = false,
    quiet = false,
  ) => {
    if (quiet && (quietSyncInFlight.current || foregroundInFlight.current)) return;
    if (quiet) quietSyncInFlight.current = true;
    else foregroundInFlight.current = true;
    const request = ++sequence.current;

    if (background && !quiet) setRefreshing(true);
    if (!background) setLoading(true);

    try {
      const next = await getDeliveryDriverDashboard();
      if (request !== sequence.current) return;
      const nextIds = new Set(next.activeAssignments.map((item) => item.id));
      const newAssignments = assignmentsInitialized.current
        ? next.activeAssignments.filter((item) => !knownAssignmentIds.current.has(item.id))
        : [];

      if (detectNewAssignments && newAssignments.length > 0) {
        toast.success(`Nuevo pedido asignado: ${newAssignments[0].orderCode}`);

        void Promise.allSettled(
          newAssignments.map((item) =>
            showLocalDeliveryAssignmentNotification({
              assignmentId: item.id,
              orderCode: item.orderCode,
              customerName: item.customerName,
            }),
          ),
        );
      }

      knownAssignmentIds.current = nextIds;
      assignmentsInitialized.current = true;
      setData(next);
      setLoadError(null);
    } catch (error) {
      if (!quiet && request === sequence.current) {
        const message = error instanceof Error ? error.message : 'No se pudo cargar el panel.';
        setLoadError(message);
        toast.error(message);
      }
    } finally {
      if (quiet) quietSyncInFlight.current = false;
      if (request === sequence.current) {
        if (!quiet) foregroundInFlight.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let unsubscribe = () => undefined;
    let connected = false;
    let lastSync = Date.now();

    const scheduleRealtimeRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        lastSync = Date.now();
        void load(true, true, true);
      }, 180);
    };

    const syncOnResume = () => {
      if (document.visibilityState === 'visible') {
        void load(true, true, true);
      }
    };

    const syncFromServiceWorker = (event: MessageEvent) => {
      if (event.data?.type === 'DELIVERY_PUSH_RECEIVED') {
        void load(true, true, true);
      }
    };

    async function initialize() {
      try {
        const logged = await isDeliveryDriverLoggedIn();
        if (!active) return;
        if (!logged) {
          router.replace(ROUTES.deliveryLogin);
          return;
        }

        await load();
        if (!active) return;

        unsubscribe = subscribeToDriverDeliveries(scheduleRealtimeRefresh, (ready) => {
          connected = ready;
          if (active) setRealtimeConnected(ready);
          if (ready) scheduleRealtimeRefresh();
        });

        // Realtime is the primary signal. A slower watchdog also covers tables
        // not published to Realtime and changes missed during reconnect.
        pollTimer = setInterval(() => {
          const interval = connected ? 60_000 : 5_000;
          if (document.visibilityState === 'visible' && Date.now() - lastSync >= interval) {
            lastSync = Date.now();
            void load(true, true, true);
          }
        }, 5000);

        window.addEventListener('focus', syncOnResume);
        document.addEventListener('visibilitychange', syncOnResume);
        navigator.serviceWorker?.addEventListener('message', syncFromServiceWorker);
      } catch {
        if (active) router.replace(ROUTES.deliveryLogin);
      }
    }

    void initialize();

    return () => {
      active = false;
      sequence.current += 1;
      foregroundInFlight.current = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      if (pollTimer) clearInterval(pollTimer);
      window.removeEventListener('focus', syncOnResume);
      document.removeEventListener('visibilitychange', syncOnResume);
      navigator.serviceWorker?.removeEventListener('message', syncFromServiceWorker);
      unsubscribe();
    };
  }, [load, router]);

  return { data, loading, refreshing, loadError, realtimeConnected, load };
}

'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { getAccessManagementDashboard } from '../services/access.service';
import type { AccessManagementDashboard } from '../types/access.types';

const EMPTY: AccessManagementDashboard = { users: [], roles: [], permissions: [] };

export function useAccessDashboard() {
  const [data, setData] = useState<AccessManagementDashboard>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const sequence = useRef(0);
  const load = useCallback(async (background = false) => {
    const request = ++sequence.current;
    background ? setRefreshing(true) : setLoading(true);
    try {
      const next = await getAccessManagementDashboard();
      if (request !== sequence.current) return;
      setData(next);
      setHasLoaded(true);
      setError(null);
    } catch (err) {
      if (request !== sequence.current) return;
      const message = err instanceof Error ? err.message : 'No se pudo cargar usuarios y roles.';
      setError(message);
      toast.error(message);
    } finally {
      if (request === sequence.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);
  useEffect(() => {
    void load();
    return () => { sequence.current += 1; };
  }, [load]);
  return { data, loading, refreshing, error, hasLoaded, load };
}

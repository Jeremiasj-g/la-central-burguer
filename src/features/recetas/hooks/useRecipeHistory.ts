'use client';

import { useEffect, useState } from 'react';
import { getRecipeVersions } from '../services/recipe-history.service';
type HistoryData = Awaited<ReturnType<typeof getRecipeVersions>>;

export function useRecipeHistory(productId: string) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const cursor = cursors[cursors.length - 1];
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<HistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    getRecipeVersions(productId, cursor).then(result => {
      if (active) { setData(result); setLoading(false); }
    }).catch(issue => {
      if (active) { setError(issue instanceof Error ? issue.message : 'No se pudo consultar el historial.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [productId, cursor, attempt]);
  function prepare() { setLoading(true); setError(null); setData(null); }
  return {
    data, loading, error, page: cursors.length,
    previous: () => { if (cursors.length > 1) { prepare(); setCursors(value => value.slice(0, -1)); } },
    next: (id: string) => { prepare(); setCursors(value => [...value, id]); },
    retry: () => { prepare(); setAttempt(value => value + 1); },
  };
}

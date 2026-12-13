'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CategoryDiscountCampaign } from '../types/descuento.types';
import { getCategoryDiscounts } from '../services/descuentos.service';

export function useCategoryDiscounts() {
  const [campaigns, setCampaigns] = useState<CategoryDiscountCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const request=useRef(0);
  const refresh = useCallback(async () => {
    const id=++request.current;
    try {
      const data = await getCategoryDiscounts();
      if(id===request.current){setCampaigns(data);setError(null);}
    } catch (err) {
      if(id===request.current)setError(err instanceof Error ? err.message : 'No se pudieron cargar las campañas.');
    } finally {
      if(id===request.current)setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onFocus = () => void refresh();
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(() => {if(!document.hidden)void refresh();}, 60_000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      request.current++;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  return { campaigns, loading, error, refresh };
}

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Category, CategoryFilters } from '../types/categoria.types';
import { getCategorias, subscribeToCategories } from '../services/categorias.service';

export function useCategorias(filters: CategoryFilters = {}) {
  const [categorias, setCategorias] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request=useRef(0);
  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);

  const loadCategorias = useCallback(async () => {
    const id=++request.current;
    try {
      setIsLoading(true);
      setError(null);
      const data=await getCategorias(JSON.parse(filtersKey) as CategoryFilters);
      if(id===request.current)setCategorias(data);
    } catch (err) {
      if(id===request.current)setError(err instanceof Error ? err.message : 'Error al cargar categorías');
    } finally {
      if(id===request.current)setIsLoading(false);
    }
  }, [filtersKey]);

  useEffect(() => {
    loadCategorias();
    const unsubscribe=subscribeToCategories(loadCategorias);
    return ()=>{request.current++;unsubscribe();};
  }, [loadCategorias]);

  return { categorias, isLoading, error, refresh: loadCategorias };
}

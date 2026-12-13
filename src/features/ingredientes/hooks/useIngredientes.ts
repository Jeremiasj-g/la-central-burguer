'use client';

import { useCallback, useEffect, useMemo, useRef,useState } from 'react';
import type { Ingredient, IngredientFilters } from '../types/ingrediente.types';
import { getIngredientes, subscribeToIngredients } from '../services/ingredientes.service';

export function useIngredientes(filters: IngredientFilters = {}) {
  const [ingredientes, setIngredientes] = useState<Ingredient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request=useRef(0);
  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);

  const loadIngredientes = useCallback(async () => {
    const id=++request.current;
    try {
      setIsLoading(true);
      setError(null);
      const data=await getIngredientes(JSON.parse(filtersKey) as IngredientFilters);if(id===request.current)setIngredientes(data);
    } catch (err) {
      if(id===request.current)setError(err instanceof Error ? err.message : 'Error al cargar ingredientes');
    } finally {
      if(id===request.current)setIsLoading(false);
    }
  }, [filtersKey]);

  useEffect(() => {
    loadIngredientes();
    const unsubscribe=subscribeToIngredients(loadIngredientes);return ()=>{request.current++;unsubscribe();};
  }, [loadIngredientes]);

  return { ingredientes, isLoading, error, refresh: loadIngredientes };
}

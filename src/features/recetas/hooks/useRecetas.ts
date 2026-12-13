'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProductRecipe } from '../types/receta.types';
import { getRecetas, subscribeToRecipes } from '../services/recetas.service';

export function useRecetas() {
  const [recetas, setRecetas] = useState<ProductRecipe[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const request=useRef(0);
  const refresh = useCallback(async () => {
    const id=++request.current;
    try {
      setIsLoading(true);
      setError(null);
      const rows=await getRecetas();if(id===request.current)setRecetas(rows);
    } catch (err) {
      if(id===request.current)setError(err instanceof Error ? err.message : 'No se pudieron cargar las recetas.');
    } finally {
      if(id===request.current)setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const unsubscribe=subscribeToRecipes(()=>void refresh());return ()=>{request.current++;unsubscribe();};
  }, [refresh]);

  return { recetas, isLoading, error, refresh };
}

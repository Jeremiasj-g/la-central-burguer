'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProductRecipe } from '../types/receta.types';
import { getRecetaByProductoId } from '../services/recetas.service';

export function useProductoReceta(productId?: string) {
  const [recipe, setRecipe] = useState<ProductRecipe | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request=useRef(0);
  const refresh = useCallback(async () => {
    const id=++request.current;
    if (!productId) {
      setRecipe(null);
      setError(null);setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const row=await getRecetaByProductoId(productId);if(id===request.current)setRecipe(row);
    } catch (err) {
      if(id===request.current)setRecipe(null);
      if(id===request.current)setError(err instanceof Error ? err.message : 'No se pudo cargar la composición.');
    } finally {
      if(id===request.current)setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void refresh();return ()=>{request.current++;};
  }, [refresh]);

  return { recipe, isLoading, error, refresh };
}

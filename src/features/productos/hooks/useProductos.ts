'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Product, ProductFilters } from '../types/producto.types';
import { getProductos, subscribeToProducts } from '../services/productos.service';

export function useProductos(filters: ProductFilters = {}) {
  const [productos, setProductos] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request=useRef(0);
  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);

  const loadProductos = useCallback(async () => {
    const id=++request.current;
    try {
      setIsLoading(true);
      setError(null);
      const data = await getProductos(JSON.parse(filtersKey) as ProductFilters);
      if(id===request.current)setProductos(data);
    } catch (err) {
      if(id===request.current)setError(err instanceof Error ? err.message : 'Error al cargar productos');
    } finally {
      if(id===request.current)setIsLoading(false);
    }
  }, [filtersKey]);

  useEffect(() => {
    loadProductos();
    const unsubscribe=subscribeToProducts(loadProductos);
    return ()=>{request.current++;unsubscribe();};
  }, [loadProductos]);

  return { productos, isLoading, error, refresh: loadProductos };
}

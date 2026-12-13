'use client';
import { useEffect, useState } from 'react';
import { getProductPriceHistory, type PriceHistoryEvent, type PriceHistoryFilters } from '../services/product-price-history.service';

export function useProductPriceHistory(initialProductId: string) {
  const [filters,setFilters]=useState<PriceHistoryFilters>({productId:initialProductId,from:'',to:''});
  const [cursors,setCursors]=useState<(string|null)[]>([null]);
  const [events,setEvents]=useState<PriceHistoryEvent[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState<string|null>(null);
  const [revision,setRevision]=useState(0);
  const cursor=cursors[cursors.length-1];
  useEffect(()=>{
    let active=true;
    getProductPriceHistory(filters,cursor).then(result=>{
      if(active){setEvents(result);setLoading(false);}
    }).catch(issue=>{
      if(active){setError(issue instanceof Error?issue.message:'No se pudo cargar el historial.');setLoading(false);}
    });
    return ()=>{active=false;};
  },[filters,cursor,revision]);
  function prepare(){setLoading(true);setError(null);setEvents([]);}
  function change(patch:Partial<PriceHistoryFilters>){prepare();setFilters(current=>({...current,...patch}));setCursors([null]);}
  return {filters,events:events.slice(0,20),hasNext:events.length>20,page:cursors.length,loading,error,change,
    retry:()=>{prepare();setRevision(value=>value+1);},
    previous:()=>{if(cursors.length>1){prepare();setCursors(value=>value.slice(0,-1));}},
    next:()=>{if(events.length>20){prepare();setCursors(value=>[...value,events[19].id]);}}};
}

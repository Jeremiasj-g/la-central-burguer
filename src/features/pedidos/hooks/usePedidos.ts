'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {OrderListFilters,OrderListPage} from '../types/pedido.types';
import {getPedidosPage,subscribeToOrders} from '../services/pedidos.service';
const initial:OrderListPage={rows:[],total:0,accepted:0,cancelled:0,page:1};
export function usePedidos(filters:OrderListFilters={}){
 const [result,setResult]=useState(initial);
 const [loadedKey,setLoadedKey]=useState<string|null>(null);
 const [isLoading,setIsLoading]=useState(true);
 const [error,setError]=useState<string|null>(null);
 const request=useRef(0);
 const key=JSON.stringify(filters);
 const load=useCallback(async(background=false)=>{
  const id=++request.current;
  if(!background)setIsLoading(true);
  try{const next=await getPedidosPage(JSON.parse(key));if(id===request.current){setResult(next);setLoadedKey(key);setError(null);}}
  catch(err){if(id===request.current){setLoadedKey(key);setError(err instanceof Error?err.message:'No se pudieron cargar los pedidos.');}}
  finally{if(id===request.current)setIsLoading(false);}
 },[key]);
 useEffect(()=>{void load();const unsub=subscribeToOrders(()=>void load(true));return ()=>{request.current++;unsub();};},[load]);
 return {...result,pedidos:result.rows,isLoading:isLoading||loadedKey!==key,error:loadedKey===key?error:null,refresh:load};
}

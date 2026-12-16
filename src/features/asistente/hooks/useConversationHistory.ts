'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { listConversations, HISTORY_PAGE_SIZE } from '../services/assistant-conversations.service';
import type { Conversation } from '../types/assistant.types';

export function useConversationHistory(onOwnerChange:()=>void) {
  const [ownerId,setOwnerId]=useState<string|null>(null);
  const [items,setItems]=useState<Conversation[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const [hasMore,setHasMore]=useState(false);
  const request=useRef<AbortController|null>(null);
  const ownerRef=useRef<string|null>(null);
  const offset=useRef(0);

  const fetchPage=useCallback(async(owner:string,append:boolean)=>{
    if(request.current) return;
    const aborter=new AbortController();
    request.current=aborter;
    setLoading(true);
    setError(null);
    try {
      const result=await listConversations(owner,append?offset.current:0,aborter.signal);
      if(aborter.signal.aborted||ownerRef.current!==owner)return;
      offset.current=(append?offset.current:0)+HISTORY_PAGE_SIZE;
      setItems(previous=>append?[...previous,...result.items.filter(next=>!previous.some(item=>item.id===next.id))]:result.items);
      setHasMore(result.hasMore);
    }catch(e){
      if(!aborter.signal.aborted&&ownerRef.current===owner)setError(e instanceof Error?e.message:'No se pudo cargar el historial.');
    }finally{
      if(request.current===aborter){request.current=null;setLoading(false);}
    }
  },[]);

  useEffect(()=>{
    // Gemini y su historial están habilitados exclusivamente para desarrollo.
    if(process.env.NODE_ENV!=='development')return;
    let subscription:{unsubscribe:()=>void}|undefined;
    let active=true;
    try {
      subscription=getSupabaseBrowserClient().auth.onAuthStateChange((_event,session)=>{
        const owner=session?.user.id??null;
        if(!active||ownerRef.current===owner)return;
        request.current?.abort();request.current=null;
        if(ownerRef.current!==null)onOwnerChange();
        ownerRef.current=owner;offset.current=0;
        setOwnerId(owner);setItems([]);setHasMore(false);setLoading(false);setError(null);
        if(owner)window.setTimeout(()=>{if(active&&ownerRef.current===owner)void fetchPage(owner,false);},0);
      }).data.subscription;
    }catch(e){window.setTimeout(()=>{if(active)setError(e instanceof Error?e.message:'No se pudo conectar con el historial.');},0);}
    return ()=>{active=false;subscription?.unsubscribe();request.current?.abort();request.current=null;ownerRef.current=null;};
  },[fetchPage,onOwnerChange]);

  function refresh(){if(ownerRef.current){request.current?.abort();request.current=null;void fetchPage(ownerRef.current,false);}}
  function loadMore(){if(ownerRef.current&&hasMore&&!loading)void fetchPage(ownerRef.current,true);}
  function upsert(item:Conversation,owner:string){
    if(ownerRef.current!==owner)return;
    // Releer el listado después de cambios de orden, evitando offsets obsoletos.
    setItems(previous=>[item,...previous.filter(c=>c.id!==item.id)]);
    refresh();
  }
  function remove(id:string,owner:string){
    if(ownerRef.current!==owner)return;
    setItems(previous=>previous.filter(c=>c.id!==id));refresh();
  }
  return {ownerId,ownerRef,items,loading,error,hasMore,refresh,loadMore,upsert,remove};
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { listConversations, type HistoryCursor } from '../services/assistant-conversations.service';
import type { Conversation } from '../types/assistant.types';

export function useConversationHistory(onOwnerChange:()=>void) {
  const [ownerId,setOwnerId]=useState<string|null>(null);
  const [items,setItems]=useState<Conversation[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const [hasMore,setHasMore]=useState(false);
  const [query,setQueryState]=useState('');
  const [archived,setArchivedState]=useState(false);
  const archivedRef=useRef(false);
  const request=useRef<AbortController|null>(null);
  const ownerRef=useRef<string|null>(null);
  const searchRef=useRef('');
  const cursor=useRef<HistoryCursor|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);

  const cancel=useCallback(()=>{
    if(timer.current!==null){clearTimeout(timer.current);timer.current=null;}
    request.current?.abort();request.current=null;
  },[]);

  const fetchPage=useCallback(async(owner:string,append:boolean)=>{
    if(request.current||(append&&!cursor.current))return;
    const aborter=new AbortController();
    const search=searchRef.current,archive=archivedRef.current;
    request.current=aborter;
    setLoading(true);setError(null);
    try{
      const result=await listConversations(owner,search,append?cursor.current:null,aborter.signal,archive);
      if(aborter.signal.aborted||ownerRef.current!==owner||searchRef.current!==search||archivedRef.current!==archive)return;
      cursor.current=result.nextCursor;
      setItems(previous=>append?[...previous,...result.items.filter(next=>!previous.some(item=>item.id===next.id))]:result.items);
      setHasMore(result.nextCursor!==null);
    }catch(e){
      if(!aborter.signal.aborted&&ownerRef.current===owner)setError(e instanceof Error?e.message:'No se pudo cargar el historial.');
    }finally{
      if(request.current===aborter){request.current=null;setLoading(false);}
    }
  },[]);

  const reset=useCallback((owner:string|null,delay=0)=>{
    cancel();cursor.current=null;
    setItems([]);setHasMore(false);setError(null);setLoading(!!owner);
    if(owner)timer.current=setTimeout(()=>{
      timer.current=null;
      if(ownerRef.current===owner)void fetchPage(owner,false);
    },delay);
  },[cancel,fetchPage]);

  useEffect(()=>{
    // Gemini y su historial están habilitados exclusivamente para desarrollo.
    if(process.env.NODE_ENV!=='development')return;
    let subscription:{unsubscribe:()=>void}|undefined;
    let active=true;
    try{
      subscription=getSupabaseBrowserClient().auth.onAuthStateChange((_event,session)=>{
        const owner=session?.user.id??null;
        if(!active||ownerRef.current===owner)return;
        if(ownerRef.current!==null){onOwnerChange();searchRef.current='';setQueryState('');archivedRef.current=false;setArchivedState(false);}
        ownerRef.current=owner;setOwnerId(owner);
        // Diferir la consulta hasta que salga el callback de Auth.
        reset(owner);
      }).data.subscription;
    }catch(e){window.setTimeout(()=>{if(active)setError(e instanceof Error?e.message:'No se pudo conectar con el historial.');},0);}
    return ()=>{active=false;subscription?.unsubscribe();cancel();ownerRef.current=null;};
  },[cancel,onOwnerChange,reset]);

  function setQuery(value:string){
    setQueryState(value);
    const next=value.trim();
    if(next===searchRef.current)return;
    searchRef.current=next;reset(ownerRef.current,250);
  }
  function refresh(){reset(ownerRef.current);}
  function loadMore(){if(ownerRef.current&&hasMore&&!loading)void fetchPage(ownerRef.current,true);}
  function setArchived(value:boolean){
    if(value===archivedRef.current)return;
    archivedRef.current=value;setArchivedState(value);reset(ownerRef.current);
  }
  return {ownerId,ownerRef,items,loading,error,hasMore,query,setQuery,archived,setArchived,refresh,loadMore};
}

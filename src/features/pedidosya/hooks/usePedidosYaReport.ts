'use client';
import { useEffect,useState } from 'react';
import { getReport } from '../services/pedidosya.service';
import type { Report, OrderSort } from '../types/pedidosya.types';
export function usePedidosYaReport(from:string,to:string,search:string,status:string,page:number,sort:OrderSort,version:number,enabled:boolean){
 const key=JSON.stringify([from,to,search,status,page,sort.key,sort.descending,version]);
 const [state,setState]=useState<{key:string;data:Report|null;error:string|null}>({key:'',data:null,error:null});
 const sortKey=sort.key,descending=sort.descending;
 useEffect(()=>{
  if(!enabled)return;
  let active=true;
  const timer=setTimeout(()=>{
   if(!from||!to||from>to){setState({key,data:null,error:'Seleccioná un período válido.'});return;}
   void getReport(from,to,search,status,page,{key:sortKey,descending}).then(data=>{if(active)setState({key,data,error:null});}).catch(e=>{if(active)setState({key,data:null,error:e instanceof Error?e.message:'No se pudo cargar el informe.'});});
  },200);
  return ()=>{active=false;clearTimeout(timer);};
 },[from,to,search,status,page,sortKey,descending,version,enabled,key]);
 return state.key===key?{data:state.data,error:state.error,loading:false}:{data:null,error:null,loading:true};
}

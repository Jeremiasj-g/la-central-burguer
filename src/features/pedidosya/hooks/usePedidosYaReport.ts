'use client';
import { useEffect,useState } from 'react';
import { getReport } from '../services/pedidosya.service';
import type { Report } from '../types/pedidosya.types';
export function usePedidosYaReport(from:string,to:string,search:string,status:string,page:number,version:number,enabled:boolean){
 const [state,setState]=useState<{data:Report|null;loading:boolean;error:string|null}>({data:null,loading:true,error:null});
 useEffect(()=>{
  if(!enabled)return;
  let active=true;
  const timer=setTimeout(()=>{
   setState({data:null,loading:true,error:null});
   if(!from||!to||from>to){setState({data:null,loading:false,error:'Seleccioná un período válido.'});return;}
   void getReport(from,to,search,status,page).then(data=>{if(active)setState({data,loading:false,error:null});}).catch(e=>{if(active)setState({data:null,loading:false,error:e instanceof Error?e.message:'No se pudo cargar el informe.'});});
  },200);
  return ()=>{active=false;clearTimeout(timer);};
 },[from,to,search,status,page,version,enabled]);
 return state;
}

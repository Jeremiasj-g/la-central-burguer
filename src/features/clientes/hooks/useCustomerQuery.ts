'use client';
import {useCallback,useEffect,useRef,useState} from 'react';

/** Ignore stale results when the operator changes tab, page or customer. */
export function useCustomerQuery<T>(load:()=>Promise<T>){
 const [state,setState]=useState<{loader:typeof load;data:T|null;error:string|null}|null>(null);
 const [loading,setLoading]=useState(true);
 const request=useRef(0);
 const refresh=useCallback(async()=>{
  const id=++request.current;
  setLoading(true);
  try{const data=await load();if(id===request.current)setState({loader:load,data,error:null});}
  catch(e){if(id===request.current)setState({loader:load,data:null,error:e instanceof Error?e.message:'No se pudieron consultar los datos.'});}
  finally{if(id===request.current)setLoading(false);}
 },[load]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(active)void refresh();});return ()=>{active=false;request.current++;};},[refresh]);
 return {previousData:state?.data??null,data:state?.loader===load?state.data:null,error:state?.loader===load?state.error:null,loading:loading||state?.loader!==load,refresh};
}

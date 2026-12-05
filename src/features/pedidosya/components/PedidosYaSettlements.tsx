'use client';
import { useEffect,useState } from 'react';
import { DatePickerField } from '@/shared/components/ui/DatePickerField';
import { Button } from '@/shared/components/ui/Button';
import type { Settlement,Stats } from '../types/pedidosya.types';
import { getSettlements,saveSettlement } from '../services/pedidosya.service';
import { money } from './PedidosYaMetrics';
export function PedidosYaSettlements({from,to,stats,onLock}:{from:string;to:string;stats:Stats|null;onLock:(v:boolean)=>void}){
 const [rows,setRows]=useState<Settlement[]|null>(null),[error,setError]=useState(''),[store,setStore]=useState(''),[reference,setReference]=useState(''),[date,setDate]=useState(to),[amount,setAmount]=useState(''),[notes,setNotes]=useState(''),[busy,setBusy]=useState(false),[version,setVersion]=useState(0);
 useEffect(()=>{onLock(busy||!!(store||reference||amount||notes));return()=>onLock(false);},[busy,store,reference,amount,notes,onLock]);
 useEffect(()=>{let active=true;void getSettlements(from,to).then(v=>{if(active)setRows(v);}).catch(e=>{if(active)setError(e instanceof Error?e.message:'No se pudieron cargar las liquidaciones.');});return()=>{active=false;};},[from,to,version]);
 async function save(){if(busy)return;setBusy(true);setError('');try{const n=Number(amount);if(!amount.trim()||!Number.isFinite(n)||n<0||!/^\d+(?:\.\d{1,2})?$/.test(amount))throw new Error('Ingresá un importe válido de hasta dos decimales.');if(from>to||!date)throw new Error('Período inválido.');await saveSettlement({store:store.trim(),reference:reference.trim(),period_start:from,period_end:to,received_on:date,received_amount:n,notes:notes.trim()||null});setStore('');setReference('');setAmount('');setNotes('');setVersion(v=>v+1);}catch(e){setError(e instanceof Error?e.message:'No se pudo guardar.');}finally{setBusy(false);}}
 const input='mt-1 block h-10 w-full rounded-sm border border-neutral-300 bg-white px-3 text-sm';
 return <div className="space-y-5"><section className="rounded-xl border border-neutral-200 bg-white p-5"><h2 className="font-semibold">Conciliación de plataforma</h2><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Importe de pago',stats?.payout],['Efectivo',stats?.cash],['Adeudado',stats?.debt],['Ingreso informado',stats?.reported_net]].map(([label,value])=><div key={String(label)}><p className="text-xs text-neutral-500">{label}</p><p className="text-xl font-semibold">{money(typeof value==='number'?value:null)}</p></div>)}</div><p className="mt-3 text-xs text-neutral-500">Importe de pago + efectivo − deuda. No confirma acreditación bancaria.</p></section>
 <section className="rounded-xl border border-neutral-200 bg-white p-5"><h2 className="font-semibold">Registrar acreditación comprobada</h2><p className="mt-1 text-xs text-neutral-500">Período de la liquidación: {from} a {to}. Registrá únicamente transferencias verificadas.</p>
 <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={e=>{e.preventDefault();void save();}}>
 <label className="text-xs text-neutral-600">Tienda<input className={input} value={store} onChange={e=>setStore(e.target.value)} required maxLength={200} disabled={busy}/></label>
 <label className="text-xs text-neutral-600">Referencia bancaria o de liquidación<input className={input} value={reference} onChange={e=>setReference(e.target.value)} required maxLength={200} disabled={busy}/></label>
 <div className="text-xs text-neutral-600">Fecha de acreditación<DatePickerField className="mt-1" ariaLabel="Fecha de acreditación" value={date} onChange={setDate} allowClear={false} disabled={busy}/></div>
 <label className="text-xs text-neutral-600">Importe acreditado<input type="number" min="0" step="0.01" className={input} value={amount} onChange={e=>setAmount(e.target.value)} required disabled={busy}/></label>
 <label className="text-xs text-neutral-600">Observaciones<input className={input} value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500} disabled={busy}/></label>
 <div className="self-end"><Button type="submit" disabled={busy||!store.trim()||!reference.trim()||!amount}>{busy?'Guardando…':'Registrar acreditación'}</Button><Button type="button" variant="secondary" className="ml-2" disabled={busy} onClick={()=>{setStore('');setReference('');setAmount('');setNotes('');setError('');}}>Descartar</Button></div>
 </form>{error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}</section>
 <section className="rounded-xl border border-neutral-200 bg-white p-5"><h2 className="font-semibold">Acreditaciones de períodos coincidentes</h2>{rows===null?<p className="mt-3 text-sm text-neutral-500">Cargando…</p>:rows.length?rows.map(r=><div key={r.id} className="flex flex-wrap justify-between gap-3 border-b border-neutral-100 py-3 text-sm"><div><p className="font-medium">{r.store} · {r.reference}</p><p className="text-xs text-neutral-500">{r.period_start} a {r.period_end} · recibido {r.received_on}</p></div><span className="font-semibold">{money(r.received_amount)}</span></div>):<p className="mt-3 text-sm text-neutral-500">Sin acreditaciones registradas.</p>}</section>
 </div>;
}

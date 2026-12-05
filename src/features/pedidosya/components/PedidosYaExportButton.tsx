'use client';
import { Download, LoaderCircle } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
export function PedidosYaExportButton({busy=false,disabled=false,onClick}:{busy?:boolean;disabled?:boolean;onClick:()=>void}){
 return <Button type="button" size="sm" disabled={disabled||busy} onClick={onClick} className="!h-9 !rounded-[11px] !bg-[#188650] !px-3.5 !text-[12px] !font-semibold !text-white !shadow-[0_3px_10px_rgba(24,134,80,.14)] transition-[background-color,box-shadow,transform] duration-200 motion-reduce:transition-none hover:!bg-[#136d41] hover:!shadow-[0_4px_13px_rgba(24,134,80,.18)] focus:!ring-[#188650]/30 active:scale-[.98]">{busy?<LoaderCircle size={14} className="animate-spin motion-reduce:animate-none"/>:<Download size={14}/>} {busy?'Generando…':'Exportar Excel'}</Button>;
}

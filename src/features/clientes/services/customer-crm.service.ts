import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type {CustomerDirectoryEntry} from './customer-account.service';

export type CustomerKind='registered'|'commercial';
export type CustomerActivity='all'|'none'|'one'|'repeat';
export type CustomerSortKey='name'|'email'|'phone'|'address'|'orders'|'createdAt'|'amount'|'lastOrder';
export type CrmOrderSort='date'|'code'|'total'|'status';
export type CrmProductSort='name'|'units'|'amount'|'orders';
export type CrmStatus='all'|'valid'|'cancelado'|'pendiente';
export type CustomerCrmEntry=CustomerDirectoryEntry & {purchases:number;amount:number;lastOrder:string|null;groupSize:number};
export interface DirectoryPage {rows:CustomerCrmEntry[];total:number;page:number;registered:number;commercial:number}
export interface CrmOrder {id:string;code:string;createdAt:string;status:string;total:number;deliveryCost:number;deliveryMethod:string;source:string;payment:string;items:{id:string;name:string;quantity:number;price:number;total:number}[]}
export interface CrmProduct {key:string;name:string;units:number;amount:number;orders:number}
export interface CustomerCrm {
 summary:{purchases:number;amount:number;average:number;firstOrder:string|null;lastOrder:string|null;cancelled:number;pending:number;units:number;favorite:string|null};
 orders:CrmOrder[];orderTotal:number;orderPage:number;products:CrmProduct[];productTotal:number;productPage:number;
}
export async function getDirectoryPage(input:{kind:CustomerKind;search:string;activity:CustomerActivity;sort:CustomerSortKey;descending:boolean;page:number}):Promise<DirectoryPage>{
 const {data,error}=await getSupabaseBrowserClient().rpc('admin_customer_directory_page',{p_kind:input.kind,p_search:input.search.trim(),p_activity:input.activity,p_sort:input.sort,p_desc:input.descending,p_page:input.page});
 if(error)throw new Error(error.message);
 const result=data as unknown as DirectoryPage;
 if(!result||!Array.isArray(result.rows)||!Number.isFinite(result.total))throw new Error('No se pudo consultar el directorio.');
 return result;
}
export async function getCustomerCrm(input:{kind:CustomerKind;id:string;status:CrmStatus;orderPage:number;orderSort:CrmOrderSort;orderDesc:boolean;productPage:number;productSort:CrmProductSort;productDesc:boolean}):Promise<CustomerCrm>{
 const {data,error}=await getSupabaseBrowserClient().rpc('admin_customer_crm',{p_kind:input.kind,p_id:input.id,p_status:input.status,p_order_page:input.orderPage,p_order_sort:input.orderSort,p_order_desc:input.orderDesc,p_product_page:input.productPage,p_product_sort:input.productSort,p_product_desc:input.productDesc});
 if(error)throw new Error(error.message);
 const result=data as unknown as CustomerCrm;
 if(!result||!result.summary||!Array.isArray(result.orders)||!Array.isArray(result.products))throw new Error('No se pudo consultar el historial del cliente.');
 return result;
}
export function validateCustomerDraft(kind:CustomerKind,creating:boolean,draft:Pick<CustomerDirectoryEntry,'name'|'phone'|'address'|'email'>,password:string):string|null{
 const name=draft.name.trim(),phone=draft.phone.trim(),digits=phone.replace(/\D/g,'');
 if(name.length<2||name.length>120)return 'Ingresá un nombre de 2 a 120 caracteres.';
 if(phone.length>40||(phone&&(!/^[+()\d .-]+$/.test(phone)||digits.length<6))||((creating||kind==='commercial')&&!phone))return 'Ingresá un teléfono válido con al menos seis dígitos.';
 if((draft.address??'').length>240)return 'La dirección admite hasta 240 caracteres.';
 if(creating&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email?.trim()??'')||(draft.email??'').length>254))return 'Ingresá un correo válido.';
 if(creating&&password.length<8)return 'La contraseña debe tener al menos ocho caracteres.';
 return null;
}

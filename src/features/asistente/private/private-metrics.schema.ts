import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const ms = Date.parse(value);
  return value.slice(0,4)!=='0000' && Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===value;
});
const period = {from:date,to:date};
export const privateMetricsInputSchema = z.discriminatedUnion('kind',[
  z.object({kind:z.literal('summary'),...period}).strict(),
  z.object({kind:z.literal('ranking'),...period,metric:z.enum(['amount','orders']),limit:z.number().int().min(1).max(20)}).strict(),
]).refine(value=>value.from<=value.to&&(Date.parse(value.to)-Date.parse(value.from))/86400000<366,'Período inválido o superior a 366 días.');
export type PrivateMetricsInput = z.infer<typeof privateMetricsInputSchema>;
const count=z.number().int().nonnegative().safe();
const amount=z.number().finite().nonnegative();
const meta={classification:z.literal('private'),source:z.literal('orders-v1'),currency:z.literal('ARS'),from:date,to:date,
  unlinkedOrders:count};
export const privateMetricsResultSchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('summary'),...meta,grossAmountArs:amount,validOrders:count,cancelledOrders:count,linkedCustomers:count}).strict(),
  z.object({kind:z.literal('ranking'),...meta,metric:z.enum(['amount','orders']),limit:z.number().int().min(1).max(20),matchingCustomers:count,
    rows:z.array(z.object({customer:z.string().min(1).max(300),amountArs:amount,orderCount:count}).strict()).max(20)}).strict(),
]);
export type PrivateMetricsResult=z.infer<typeof privateMetricsResultSchema>;
export function businessToday(now=new Date()){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
function normalize(question:string){
  return question.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').replace(/^[¿¡]+|[?.!]+$/g,'');
}
/** Los pedidos de métricas reales (incluso incompletos) no se envían a Gemini. */
export function isPrivateQuestion(question:string){
  const text=normalize(question);
  if(/\b(fictici[oa]s?|imaginari[oa]s?|simulad[oa]s?|inventad[oa]s?)\b/.test(text))return false;
  return /\b(top\s*\d*\s*(de )?clientes|ranking de clientes|mejores clientes|resumen de ventas|facturacion|cuanto vendimos|cuanto se vendio|ventas reales|clientes reales|datos reales|pedidos reales|telefonos de clientes|mis ventas|nuestros clientes|productos mas vendidos|cuanto facture|cuanto facturamos|rentabilidad de productos|ganancia neta)\b/.test(text);
}
export const PRIVATE_HELP='Para consultar datos reales, indicá un período y criterio. Por ejemplo:\n\n- Top 10 clientes por facturación este mes\n- Top 10 clientes por pedidos del 2026-12-01 al 2026-12-18\n- Resumen de ventas este mes\n\nEste chat es privado: no se envía a Gemini. Para preguntas generales o ficticias, iniciá un nuevo chat.';
/** Gramática cerrada, validada nuevamente en el servidor. */
export function parsePrivateQuestion(question:string, today=businessToday()):PrivateMetricsInput|null {
  let text=normalize(question).replace(/^(mostrame|dame|decime|quiero ver|genera|generame|cual fue|cual es) (el |la |un )?/,'');
  text=text.replace(/^top (\d{1,2}) de clientes /,'top $1 clientes ');
  text=text.replace(/\b(?:(?:de|durante|en) )?(este mes|mes actual)$/, 'del '+today.slice(0,7)+'-01 al '+today);
  const previousEnd=new Date(today.slice(0,7)+'-01T00:00:00Z');
  previousEnd.setUTCDate(0);
  const lastDay=previousEnd.toISOString().slice(0,10);
  text=text.replace(/\b(?:(?:del|durante el|en el) )?mes pasado$/, 'del '+lastDay.slice(0,7)+'-01 al '+lastDay);
  text=text.replace(/^cuanto vendimos /,'resumen de ventas ').replace(/^facturacion (total )?/,'resumen de ventas ');
  let candidate:unknown;
  const summary=/^resumen de ventas del (\d{4}-\d{2}-\d{2}) al (\d{4}-\d{2}-\d{2})$/.exec(text);
  const ranking=/^top (\d{1,2}) clientes por (facturacion|pedidos) del (\d{4}-\d{2}-\d{2}) al (\d{4}-\d{2}-\d{2})$/.exec(text);
  if(summary)candidate={kind:'summary',from:summary[1],to:summary[2]};
  else if(ranking)candidate={kind:'ranking',limit:Number(ranking[1]),metric:ranking[2]==='facturacion'?'amount':'orders',from:ranking[3],to:ranking[4]};
  else return null;
  const parsed=privateMetricsInputSchema.safeParse(candidate);
  return parsed.success&&parsed.data.to<=today?parsed.data:null;
}

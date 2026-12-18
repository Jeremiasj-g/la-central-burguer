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
  return /\b(top\s*\d*\s*(de )?clientes|ranking de clientes|mejores clientes|resumen de ventas|ventas (?:totales|de|en|este mes|del mes)|facturacion|cuanto vendimos|cuanto se vendio|ventas reales|clientes reales|datos reales|pedidos reales|telefonos de clientes|mis ventas|nuestros clientes|productos mas vendidos|cuanto facture|cuanto facturamos|rentabilidad de productos|ganancia neta)\b/.test(text);
}
export const PRIVATE_HELP='Para consultar datos reales, indicá un período y criterio. Por ejemplo:\n\n- ¿Cuánto vendimos en noviembre?\n- Top 10 clientes por facturación este mes\n- Top 10 clientes por pedidos del 2026-12-01 al 2026-12-18\n\nEste chat es privado: no se envía a Gemini. Para preguntas generales o ficticias, iniciá un nuevo chat.';
const months=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const monthPattern=new RegExp('^(?:(?:en|de|durante|del) (?:el )?)?(?:mes de )?('+months.join('|')+'|setiembre)(?:(?: de)? ([0-9]{4}))?$');
function monthRange(year:number,month:number,today:string):{from:string;to:string}|null{
  if(year<1||year>9999||month<1||month>12)return null;
  const from=String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-01';
  if(from>today)return null;
  const end=new Date(from+'T00:00:00Z');
  end.setUTCMonth(end.getUTCMonth()+1,0);
  const to=end.toISOString().slice(0,10);
  return {from,to:to>today?today:to};
}
function resolvePeriod(text:string,today:string):{from:string;to:string}|null{
  const explicit=/^(?:del|desde el|desde) (\d{4}-\d{2}-\d{2}) (?:al|hasta el|hasta) (\d{4}-\d{2}-\d{2})$/.exec(text);
  if(explicit)return {from:explicit[1],to:explicit[2]};
  const year=Number(today.slice(0,4)),month=Number(today.slice(5,7));
  if(/^(?:(?:de|durante|en) )?(?:este mes|mes actual)$/.test(text))return monthRange(year,month,today);
  if(/^(?:(?:del|durante el|en el|el) )?mes pasado$/.test(text))return monthRange(month===1?year-1:year,month===1?12:month-1,today);
  const named=monthPattern.exec(text);
  if(!named)return null;
  const namedMonth=months.indexOf(named[1]==='setiembre'?'septiembre':named[1])+1;
  // Sin año: ocurrencia más reciente del mes, sin inventar ventas futuras.
  const namedYear=named[2]?Number(named[2]):namedMonth>month?year-1:year;
  return monthRange(namedYear,namedMonth,today);
}
/** Gramática cerrada y parámetros validados; nunca se genera SQL ni se llama a Gemini. */
export function parsePrivateQuestion(question:string, today=businessToday()):PrivateMetricsInput|null {
  if(!date.safeParse(today).success)return null;
  const text=normalize(question)
    .replace(/^(?:hola|buenas(?: tardes| noches)?|buen dia|buenos dias)[,!: ]+/,'')
    .replace(/^(?:mostrame|muestrame|dame|dime|decime|quiero ver|genera|generame|cual fue|cual es) (?:el |la |un )?/,'')
    .replace(/^[¿¡]+/,'')
    .replace(/(?:[,;]?\s+(?:por favor|porfa|porfis|gracias))+[?.!]*$/,'')
    .replace(/[?.!]+$/,'').trim();
  const summary=/^(?:resumen de ventas|cuanto vendimos|cuanto se vendio|cuanto facturamos|cuanto facture|facturacion(?: total)?|ventas(?: totales)?) (.+)$/.exec(text);
  const ranking=/^top (\d{1,2}) (?:de )?clientes por (facturacion|pedidos) (.+)$/.exec(text);
  if(!summary&&!ranking)return null;
  const range=resolvePeriod(summary?summary[1]:ranking![3],today);
  if(!range)return null;
  const candidate=summary?{kind:'summary',...range}:{kind:'ranking',...range,limit:Number(ranking![1]),metric:ranking![2]==='facturacion'?'amount':'orders'};
  const parsed=privateMetricsInputSchema.safeParse(candidate);
  return parsed.success&&parsed.data.to<=today?parsed.data:null;
}

/** Calendar operations use UTC as a date-only representation; timestamps use the business timezone. */
export const REPORT_TIME_ZONE = 'America/Argentina/Buenos_Aires';
const dayFormatter = new Intl.DateTimeFormat('en-CA', {timeZone:REPORT_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
const hourFormatter = new Intl.DateTimeFormat('en-GB', {timeZone:REPORT_TIME_ZONE,hour:'2-digit',hourCycle:'h23'});
export function businessDay(date: Date | string) {
  const parts=dayFormatter.formatToParts(new Date(date));
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type)?.value).join('-');
}
export function calendarDate(day: string) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Seleccioná una fecha válida.');
  const date=new Date(day+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==day) throw new Error('Seleccioná una fecha válida.');
  return date;
}
export const calendarKey=(date:Date)=>date.toISOString().slice(0,10);
export const businessCalendar=(value:Date|string)=>calendarDate(businessDay(value));
export const businessHour=(value:Date|string)=>Number(hourFormatter.format(new Date(value)));
export function reportRange(from:string,to:string){
  const start=calendarDate(from),end=calendarDate(to);
  if(start>end)throw new Error('La fecha desde no puede ser posterior a la fecha hasta.');
  if(to>businessDay(new Date()))throw new Error('El reporte no puede incluir fechas posteriores a hoy.');
  end.setUTCDate(end.getUTCDate()+1);
  // Resolve midnight in the named zone, including historical offset changes.
  const midnight=(date:Date)=>{
    const target=date.getTime();
    let instant=target;
    const f=new Intl.DateTimeFormat('en-GB',{timeZone:REPORT_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    for(let i=0;i<3;i++){
      const parts=f.formatToParts(new Date(instant));
      const v=(type:string)=>Number(parts.find(p=>p.type===type)?.value);
      const represented=Date.UTC(v('year'),v('month')-1,v('day'),v('hour'),v('minute'),v('second'));
      instant+=target-represented;
    }
    return new Date(instant).toISOString();
  };
  return {from:midnight(start),to:midnight(end)};
}
export const calendarLabel=(date:Date,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat('es-AR',{...options,timeZone:'UTC'}).format(date);

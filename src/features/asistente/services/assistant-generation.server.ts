import { APICallError, EmptyResponseBodyError, InvalidResponseDataError, JSONParseError, TypeValidationError, type TextStreamPart, type ToolSet } from 'ai';
import { setTimeout as delay } from 'node:timers/promises';
import type { TurnStatus } from '../types/assistant.types';

const googleStatuses=['CANCELLED','UNKNOWN','INVALID_ARGUMENT','DEADLINE_EXCEEDED','NOT_FOUND','ALREADY_EXISTS','PERMISSION_DENIED','RESOURCE_EXHAUSTED','FAILED_PRECONDITION','ABORTED','OUT_OF_RANGE','UNIMPLEMENTED','INTERNAL','UNAVAILABLE','DATA_LOSS','UNAUTHENTICATED'];
const rawFinishReasons=['STOP','MAX_TOKENS','SAFETY','RECITATION','LANGUAGE','OTHER','BLOCKLIST','PROHIBITED_CONTENT','SPII','MALFORMED_FUNCTION_CALL','UNEXPECTED_TOOL_CALL','IMAGE_SAFETY','IMAGE_PROHIBITED_CONTENT','IMAGE_OTHER','NO_IMAGE','MODEL_ARMOR','CONTINUATION','FINISH_REASON_UNSPECIFIED'];
const transientStatuses=[408,500,502,503,504];
const networkCodes=['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET'];

type Failure={code:string;httpStatus:number|null;providerStatus:string|null;networkCode:string|null;retryable:boolean;message:string};
function failure(code:string,message:string,fields:Partial<Omit<Failure,'code'|'message'>>={}):Failure {
  return {code,message,httpStatus:null,providerStatus:null,networkCode:null,retryable:false,...fields};
}
function object(value:unknown):Record<string,unknown> {
  return value!==null&&typeof value==='object'?value as Record<string,unknown>:{};
}
function allow(value:unknown,values:string[]):string|null {
  return typeof value==='string'&&values.includes(value)?value:null;
}
export function classifyProviderError(error:unknown):Failure {
  const root=object(error);
  const networkCode=allow(root.code,networkCodes)??allow(object(root.cause).code,networkCodes)??allow(object(object(root.cause).cause).code,networkCodes);
  if(APICallError.isInstance(error)){
    const data=object(error.data);
    const providerStatus=allow(object(data.error).status,googleStatuses)??allow(data.status,googleStatuses);
    const httpStatus=typeof error.statusCode==='number'&&Number.isInteger(error.statusCode)&&error.statusCode>=100&&error.statusCode<=599?error.statusCode:null;
    const fields={httpStatus,providerStatus,networkCode};
    if(httpStatus===429||providerStatus==='RESOURCE_EXHAUSTED')return failure('quota','Gemini alcanzó un límite de uso. Esperá antes de reintentar.',fields);
    if(httpStatus===401||httpStatus===403||providerStatus==='UNAUTHENTICATED'||providerStatus==='PERMISSION_DENIED')return failure('access','Gemini rechazó la clave o el acceso al modelo.',fields);
    if(httpStatus===404||providerStatus==='NOT_FOUND')return failure('model_not_found','Modelo de Gemini no disponible.',fields);
    if(httpStatus===400||providerStatus==='INVALID_ARGUMENT'||providerStatus==='FAILED_PRECONDITION')return failure('invalid_request','Gemini rechazó el formato o la configuración de la consulta.',fields);
    if((httpStatus!==null&&transientStatuses.includes(httpStatus))||['INTERNAL','UNAVAILABLE','DEADLINE_EXCEEDED'].includes(providerStatus??''))return failure('provider_unavailable','Gemini no pudo responder temporalmente. Intentá nuevamente.',{...fields,retryable:true});
    if(networkCode)return failure('network','La conexión con Gemini se interrumpió.',{...fields,retryable:httpStatus===null});
    return failure('provider_error','Gemini devolvió un error inesperado. Intentá nuevamente.',fields);
  }
  if(JSONParseError.isInstance(error))return failure('json_parse','Gemini devolvió una respuesta que no se pudo interpretar.');
  if(TypeValidationError.isInstance(error))return failure('schema_validation','La respuesta de Gemini no coincide con el formato esperado por el SDK.');
  if(InvalidResponseDataError.isInstance(error))return failure('invalid_response','Gemini devolvió una respuesta con un formato inesperado.');
  if(EmptyResponseBodyError.isInstance(error))return failure('empty_response','Gemini no devolvió una respuesta.');
  if(networkCode)return failure('network','La conexión con Gemini se interrumpió.',{networkCode,retryable:true});
  return failure('unexpected','No se pudo consultar Gemini. Intentá nuevamente.');
}
function interruption(signal:AbortSignal,timeout:AbortSignal):Failure {
  return timeout.aborted&&signal.reason===timeout.reason
    ?failure('timeout','Gemini superó el tiempo máximo de espera (45 segundos). Podés reintentar.')
    :signal.aborted?failure('cancelled','Respuesta detenida o conexión cerrada.')
    :failure('provider_abort','Gemini interrumpió la generación.');
}

type Attempt={
  durationMs:number;firstTextMs:number|null;finishReason:string|null;providerFinishReason:string|null;
  errorCode:string|null;httpStatus:number|null;providerStatus:string|null;networkCode:string|null;
  inputTokens:number|null;outputTokens:number|null;
};
const tokens=(value:number|undefined)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
const elapsed=(started:number)=>Math.round(performance.now()-started);

export async function generateAssistantResponse(options:{
  model:string;contextTurns:number;contextValid?:boolean;signal:AbortSignal;timeout:AbortSignal;
  createStream:(onError:(error:unknown)=>void)=>AsyncIterable<TextStreamPart<ToolSet>>;
  onText:(text:string)=>void;
}) {
  const started=performance.now(),attempts:Attempt[]=[];
  let answer='',status:TurnStatus='error',errorMessage:string|null=null,finishReason:'STOP'|'MAX_TOKENS'='STOP',firstTextMs:number|null=null;
  for(let index=0;index<2;index++){
    const attemptStart=performance.now();
    let issue:Failure|null=null;
    let observedError:Failure|null=null;
    let toolUsed=false;
    let attemptFirstText:number|null=null,reason:string|null=null,rawReason:string|null=null,inputTokens:number|null=null,outputTokens:number|null=null;
    try{
      if(options.signal.aborted)throw options.signal.reason;
      if(options.contextValid===false){issue=failure('invalid_context','No se pudo recuperar el contexto de la conversación. Volvé a abrirla.');}
      else {
        for await(const event of options.createStream(error=>{observedError=classifyProviderError(error);})){
          if(event.type==='text-delta'&&event.text){
            attemptFirstText??=elapsed(attemptStart);firstTextMs??=elapsed(started);answer+=event.text;options.onText(event.text);
          }
          if(event.type==='tool-call'||event.type==='tool-result')toolUsed=true;
          if(event.type==='tool-error'){toolUsed=true;issue=failure('tool_error','No se pudo ejecutar la herramienta de prueba. Intentá nuevamente.');break;}
          if(event.type==='error'){issue=classifyProviderError(event.error);break;}
          if(event.type==='abort'){issue=interruption(options.signal,options.timeout);status='interrupted';break;}
          if(event.type==='finish-step'){
            const stepInput=tokens(event.usage.inputTokens),stepOutput=tokens(event.usage.outputTokens);
            if(stepInput!==null)inputTokens=(inputTokens??0)+stepInput;
            if(stepOutput!==null)outputTokens=(outputTokens??0)+stepOutput;
          }
          if(event.type==='finish'){
            reason=allow(event.finishReason,['stop','length','content-filter','tool-calls','error','other'])??'other';rawReason=allow(event.rawFinishReason,rawFinishReasons)??(event.rawFinishReason?'OTHER':null);
            inputTokens=tokens(event.totalUsage.inputTokens)??inputTokens;outputTokens=tokens(event.totalUsage.outputTokens)??outputTokens;
            if(observedError)issue=observedError;
            else if((reason==='stop'||reason==='length')&&answer.trim()){
              status='completed';finishReason=reason==='length'?'MAX_TOKENS':'STOP';
            }else if(reason==='content-filter')issue=failure('content_filter','Gemini bloqueó la respuesta según sus filtros de contenido.');
            else if(reason==='stop'||reason==='length')issue=failure('empty_response','Gemini no devolvió texto.');
            else issue=failure('finish_error','Gemini no pudo completar la respuesta.');
            break;
          }
        }
      }
    }catch(error){issue=classifyProviderError(error);}
    if(options.signal.aborted&&status!=='completed'){status='interrupted';issue=interruption(options.signal,options.timeout);}
    if(status!=='completed')issue??=observedError??failure('stream_incomplete','La respuesta terminó antes de completarse.');
    attempts.push({durationMs:elapsed(attemptStart),firstTextMs:attemptFirstText,finishReason:reason,providerFinishReason:rawReason,
      errorCode:issue?.code??null,httpStatus:issue?.httpStatus??null,providerStatus:issue?.providerStatus??null,networkCode:issue?.networkCode??null,inputTokens,outputTokens});
    errorMessage=issue?.message??null;
    if(status==='completed'||status==='interrupted'||answer.length>0||toolUsed||!issue?.retryable||index===1)break;
    try{await delay(500,undefined,{signal:options.signal});}
    catch{status='interrupted';errorMessage=interruption(options.signal,options.timeout).message;break;}
  }
  const terminalCode=status==='interrupted'?interruption(options.signal,options.timeout).code:attempts.at(-1)?.errorCode??null;
  return {answer,status,errorMessage,finishReason,diagnostics:{version:1,model:options.model,contextTurns:options.contextTurns,
    durationMs:elapsed(started),firstTextMs,terminalCode,attempts}};
}

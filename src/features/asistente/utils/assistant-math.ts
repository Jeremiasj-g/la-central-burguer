// Streamdown usa $$ para no interpretar un precio en pesos como una fórmula.
// Adaptamos delimitadores LaTeX habituales y variantes antiguas sólo al renderizar.
const escaped=(text:string,index:number)=>{
  let count=0;
  while(index>0&&text[--index]==='\\')count++;
  return count%2===1;
};
const literalSymbolsInsideMath=(text:string)=>text.replace(/[$%]/g,(value,index)=>escaped(text,index)?value:'\\'+value);
const looksLikeMath=(text:string)=>{
  const body=text.trim();
  return /^[+-]?\d+(?:[.,]\d+)*(?:\\?%)?$/.test(body)||
    /\\(?:[a-zA-Z]+|[%{}])|[=^_±×÷≤≥∑∫√]/.test(body)||
    /^[a-zA-Z]$/.test(body)||
    (/^[a-zA-Z0-9() .]+[+*/-][a-zA-Z0-9() .+*/-]+$/.test(body)&&!/\p{L}{2,}\s+\p{L}{2,}/u.test(body));
};

function findSingleClose(text:string,start:number,legacyCurrency=false):number {
  for(let j=start;j<text.length&&text[j]!=='\n';j++){
    if(text[j]!=='$'||escaped(text,j))continue;
    if(text[j+1]==='$'||text[j-1]==='$')return -1;
    // Sólo saltar signos de moneda internos si ya hay evidencia de una fórmula.
    if(/\d/.test(text[j+1]??'')){
      if(legacyCurrency||/\\[a-zA-Z]+|[=^_]/.test(text.slice(start,j)))continue;
      return -1;
    }
    // Nunca buscar otro cierre si el primero no forma una expresión válida.
    const body=text.slice(start,j);
    return body&&!/^\s|\s$/.test(body)&&looksLikeMath(body)?j:-1;
  }
  return -1;
}
function findDoubleClose(text:string,start:number):number {
  for(let j=start;j<text.length-1;j++){
    if(text[j]==='$'&&text[j+1]==='$'&&!escaped(text,j))return j;
  }
  return -1;
}
const plainText=(text:string)=>text.replace(/\\text\{([^{}\n]+)\}/g,'$1');

function normalizeParagraph(text:string):string {
  let result='',plain='',i=0;
  const flush=()=>{result+=plainText(plain);plain='';};
  while(i<text.length){
    let body:string|null=null,end=i,display=false;
    if(text[i]==='\\'&&!escaped(text,i)&&(text[i+1]==='('||text[i+1]==='[')){
      const block=text[i+1]==='[',closing=block?'\\]':'\\)';
      const close=text.indexOf(closing,i+2);
      if(close>=0){body=text.slice(i+2,close);end=close+2;display=block;}
    }else if(text[i]==='$'&&!escaped(text,i)){
      const double=text[i+1]==='$',start=i+(double?2:1);
      if(double){
        const close=findDoubleClose(text,start);
        if(close>=0){body=text.slice(start,close);end=close+2;}
        else if(/^\d/.test(text.slice(start))){
          // Históricos con delimitador simple seguido de moneda: $$100 + $200...$
          const oldClose=findSingleClose(text,start,true);
          if(oldClose>=0&&/\\[a-zA-Z]+|[=^_]/.test(text.slice(start,oldClose))){
            body='$'+text.slice(start,oldClose);end=oldClose+1;
          }
        }
        if(body===null){plain+='\\$\\$';i=start;continue;}
        display=!text.slice(0,i).trim()&&!text.slice(end).trim();
      }else if(!/\s/.test(text[start]??' ')){
        const close=findSingleClose(text,start);
        if(close>=0){body=text.slice(start,close);end=close+1;}
      }
    }
    if(body===null){plain+=text[i++];continue;}
    flush();
    const math=literalSymbolsInsideMath(body.trim());
    // Streamdown requiere delimitadores en líneas propias para bloques multilínea.
    // Una fórmula inline jamás puede tomar posesión del párrafo siguiente.
    if(display&&!text.slice(0,i).trim()&&!text.slice(end).trim())result+='$$\n'+math+'\n$$';
    else result+='$$'+math.replace(/\r?\n/g,' ')+'$$';
    i=end;
  }
  flush();
  return result;
}
function normalizeProse(text:string):string {
  // No emparejar delimitadores a través de títulos, separadores o párrafos.
  return text.split(/(\r?\n[ \t]*\r?\n)/).map((paragraph,index)=>index%2?paragraph:normalizeParagraph(paragraph)).join('');
}
function normalizeOutsideInlineCode(text:string):string {
  let output='',last=0;
  for(const match of text.matchAll(/(`+)([^]*?)\1(?!`)/g)){
    const index=match.index??0;
    output+=normalizeProse(text.slice(last,index))+match[0];
    last=index+match[0].length;
  }
  return output+normalizeProse(text.slice(last));
}
export function normalizeAssistantMath(text:string):string {
  // No modificar contenido de bloques de código, ni siquiera durante streaming.
  let output='',prose='',fence:{marker:string;length:number}|null=null;
  for(const line of text.match(/[^\n]*\n|[^\n]+$/g)??[]){
    const marker=line.match(/^ {0,3}(`{3,}|~{3,})(.*)(?:\r?\n)?$/);
    if(fence){
      output+=line;
      if(marker&&marker[1][0]===fence.marker&&marker[1].length>=fence.length&&!marker[2].trim())fence=null;
    }else if(marker){
      output+=normalizeOutsideInlineCode(prose)+line;prose='';
      fence={marker:marker[1][0],length:marker[1].length};
    }else prose+=line;
  }
  return output+normalizeOutsideInlineCode(prose);
}

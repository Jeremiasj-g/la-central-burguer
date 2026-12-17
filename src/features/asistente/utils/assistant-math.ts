// Streamdown usa $$ para no interpretar un precio en pesos como una fórmula.
// Adaptamos delimitadores LaTeX habituales y variantes antiguas sólo al renderizar.
const escaped=(text:string,index:number)=>{
  let count=0;
  while(index>0&&text[--index]==='\\')count++;
  return count%2===1;
};
const currencyInsideMath=(text:string)=>text.replace(/\$/g,(value,index)=>escaped(text,index)?value:'\\$');
const looksLikeMath=(text:string)=>
  /\\[a-zA-Z]+|[=^_±×÷≤≥∑∫√]|\d\s*[+*/-]\s*\d/.test(text)||
  /^[a-zA-Z]$/.test(text.trim())||/^[a-zA-Z0-9() .]+[+*/-][a-zA-Z0-9() .+*/-]+$/.test(text.trim())&&!/\p{L}{2,}\s+\p{L}{2,}/u.test(text);

function normalizeLine(line:string):string {
  let result='',i=0;
  while(i<line.length){
    if(line[i]!=='$'||escaped(line,i)){result+=line[i++];continue;}
    const double=line[i+1]==='$';
    const start=i+(double?2:1);
    let end=-1,closeLength=0;
    if(double){
      for(let j=start;j<line.length-1;j++){
        if(line[j]==='$'&&line[j+1]==='$'&&!escaped(line,j)){end=j;closeLength=2;break;}
      }
    }
    if(end<0){
      // Un $ seguido de un número dentro de la expresión es moneda, no cierre.
      for(let j=start;j<line.length;j++){
        if(line[j]==='$'&&!escaped(line,j)&&line[j+1]!=='$'&&!/\d/.test(line[j+1]??'')&&line[j-1]!=='$'){
          const candidate=line.slice(start,j);
          if(looksLikeMath(candidate)){end=j;closeLength=1;}
          break;
        }
      }
    }
    if(end<0){result+=line.slice(i,start);i=start;continue;}
    let body=line.slice(start,end);
    // Respuestas antiguas: $ (delimitador) + $ (moneda), con cierre simple.
    if(double&&closeLength===1&&/^\d/.test(body))body='$'+body;
    result+='$$'+currencyInsideMath(body)+'$$';
    i=end+closeLength;
  }
  return result;
}
function normalizeProse(text:string):string {
  // Delimitadores de bloque explícitos y fórmulas inline tradicionales.
  // Mantener los bloques completos fuera del escaneo por línea.
  const blocks=/^([ \t]*)\$\$[ \t]*\r?\n([\s\S]*?)^\1\$\$[ \t]*(?=\r?$)|\\\[([\s\S]*?)\\\]/gm;
  let output='',last=0;
  for(const match of text.matchAll(blocks)){
    const index=match.index??0;
    output+=normalizeInline(text.slice(last,index));
    const indent=match[1]??'';
    const body=currencyInsideMath((match[2]??match[3]??'').trim());
    output+=indent+'$$\n'+body.split('\n').map(line=>indent+line).join('\n')+'\n'+indent+'$$';
    last=index+match[0].length;
  }
  return output+normalizeInline(text.slice(last));
}
function normalizeInline(text:string):string {
  return text.replace(/\\\(([^\n]*?)\\\)/g,(_match,body:string)=>'$$'+currencyInsideMath(body)+'$$')
    .split('\n').map(normalizeLine).join('\n');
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

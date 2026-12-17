'use client';

import { memo, useRef, useState, type ComponentProps } from 'react';
import { Streamdown } from 'streamdown';
import { math } from '@streamdown/math';
import 'katex/dist/katex.min.css';
import { normalizeAssistantMath } from '../utils/assistant-math';
import { Copy, Check, Download, Maximize2 } from 'lucide-react';
import { Modal } from '@/shared/components/ui/Modal';

const actionClass = 'rounded-md p-2 text-neutral-500 transition-colors duration-200 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-central-orange';
const tableClass = 'w-full border-collapse text-left text-sm text-neutral-800 [&_th]:bg-neutral-50 [&_th]:font-semibold [&_th]:text-neutral-700 [&_td]:font-normal [&_th]:px-3 [&_td]:px-3 [&_th]:py-2.5 [&_td]:py-2.5 [&_tr]:border-b [&_tr]:border-neutral-200 [&_tr:last-child]:border-b-0';

function MarkdownTable({children}: ComponentProps<'table'>) {
  const tableRef = useRef<HTMLTableElement>(null);
  const [expanded,setExpanded] = useState(false);
  const [copied,setCopied] = useState(false);
  const [error,setError] = useState('');
  function readRows() {
    return Array.from(tableRef.current?.rows??[]).map(row=>Array.from(row.cells).map(cell=>cell.innerText));
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(readRows().map(row=>row.join('\t')).join('\n'));
      setCopied(true);setError('');
    }catch{setError('No se pudo copiar la tabla.');}
  }
  function download() {
    const csv=readRows().map(row=>row.map(value=>'"'+(/^[=+@\-\t\r]/.test(value)?"'"+value:value).replaceAll('"','""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='central-assistant.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="my-4 min-w-0 overflow-hidden rounded-lg border border-neutral-200 bg-white text-neutral-900">
    <div className="flex items-center justify-end gap-1 border-b border-neutral-200 bg-white px-2 py-1">
      <button type="button" className={actionClass} title="Copiar tabla" aria-label="Copiar tabla" onClick={()=>void copy()}>{copied?<Check size={16}/>:<Copy size={16}/>}</button>
      <button type="button" className={actionClass} title="Descargar CSV" aria-label="Descargar CSV" onClick={download}><Download size={16}/></button>
      <button type="button" className={actionClass} title="Ampliar tabla" aria-label="Ampliar tabla" onClick={()=>setExpanded(true)}><Maximize2 size={16}/></button>
    </div>
    {error&&<p role="alert" className="px-3 py-2 text-xs text-neutral-600">{error}</p>}
    <div className="overflow-x-auto"><table ref={tableRef} className={tableClass}>{children}</table></div>
    <Modal open={expanded} onClose={()=>setExpanded(false)} title="Vista ampliada de tabla" size="xl" theme="light" panelClassName="bg-white text-neutral-900">
      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white"><table className={tableClass}>{children}</table></div>
    </Modal>
  </div>;
}

const components = {table: MarkdownTable};
const plugins = {math};

export const AssistantMarkdown = memo(function AssistantMarkdown({text, streaming = false}: {text:string; streaming?:boolean}) {
  return (
    <div className="min-w-0 max-w-full [--background:#ffffff] [--foreground:#171717] [--muted:#f5f5f5] [--muted-foreground:#737373] [--border:#e5e5e5] [--card:#ffffff] [--card-foreground:#171717] [--popover:#ffffff] [--popover-foreground:#171717] [--accent:#f5f5f5] [--accent-foreground:#171717]">
      <Streamdown
        mode={streaming ? 'streaming' : 'static'}
        isAnimating={streaming}
        controls={false}
        components={components}
        plugins={plugins}
        disallowedElements={['img','iframe','video','audio','script','style','object','embed','form','button']}
        className="min-w-0 max-w-full break-words text-sm leading-relaxed text-neutral-900 [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_strong]:font-semibold [&_a]:text-central-ember [&_a]:underline [&_blockquote]:border-neutral-300 [&_blockquote]:text-neutral-600 [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_.katex]:inline-block [&_.katex]:max-w-full [&_.katex]:overflow-x-auto [&_.katex]:align-middle [&_.katex]:py-0.5 [&_.katex-display>.katex]:overflow-visible [&_.katex-display]:max-w-full [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex-display]:py-1"
      >{normalizeAssistantMath(text)}</Streamdown>
    </div>
  );
});


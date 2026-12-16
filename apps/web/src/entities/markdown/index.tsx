import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {useState} from 'react';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
export function Markdown({ text }: {text:string}) {
  return <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm,remarkMath]} rehypePlugins={[[rehypeKatex,{trust:false,strict:'ignore'}]]} skipHtml components={{
    img: ({alt}) => <span className="image-placeholder">[Image: {alt || 'omitted'}]</span>,
    a: ({children}) => <span className="md-link">{children}</span>
  }}>{text}</ReactMarkdown></div>;
}
export function MarkdownViewer({text,label,state,expanded=false}:{text:string;label:string;state:string;expanded?:boolean}) {
  const [open,setOpen]=useState(false);
  const [source,setSource]=useState(false);
  const [notice,setNotice]=useState('');
  async function copy(raw:boolean) {
    try {
      if(raw) await navigator.clipboard.writeText(text);
      else if(navigator.clipboard.write && typeof ClipboardItem!=='undefined') {
        const el=document.getElementById('expanded-markdown-content');
        if(!el) return;
        await navigator.clipboard.write([new ClipboardItem({
          'text/plain':new Blob([el.innerText],{type:'text/plain'}),
          'text/html':new Blob([el.innerHTML],{type:'text/html'})
        })]);
      } else throw new Error('Rendered copy is unavailable. Use source copy.');
      setNotice('Copied');
    } catch {setNotice('Clipboard unavailable. Select text to copy.');}
  }
  return <div className="markdown-viewer">
    {!expanded && <><div className="result-state">{state}</div><Markdown text={text}/></>}
    <div className="viewer-actions"><button onClick={()=>{setOpen(true);setSource(false);setNotice('');}}>Expand {label}</button>
      <button aria-label={'Copy '+label} onClick={()=>void copy(true)}>Copy</button>
      {notice && !open && <span role="status">{notice}</span>}</div>
    {open && <SurfaceDialog title={label} onClose={()=>setOpen(false)}>
      <div className="viewer-toolbar"><span className="result-state">{state}</span>
        <button onClick={()=>setSource(!source)}>{source?'Rendered view':'Source view'}</button>
        <button onClick={()=>void copy(true)}>Copy source</button><button onClick={()=>void copy(false)}>Copy rendered</button>
      </div>
      <div className="expanded-markdown">
        <div id="expanded-markdown-content" hidden={source}><Markdown text={text}/></div>
        {source && <pre>{text}</pre>}
      </div>
      <span role="status">{notice}</span>
    </SurfaceDialog>}
  </div>;
}
export function downloadText(text: string, name = 'output.md') {
  const url = URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

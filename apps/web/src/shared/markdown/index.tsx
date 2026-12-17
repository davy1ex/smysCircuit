import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
export function Markdown({ text }: {text:string}) {
  return <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm,remarkMath]} rehypePlugins={[[rehypeKatex,{trust:false,strict:'ignore'}]]} skipHtml components={{
    img: ({alt}) => <span className="image-placeholder">[Image: {alt || 'omitted'}]</span>,
    a: ({children}) => <span className="md-link">{children}</span>
  }}>{text}</ReactMarkdown></div>;
}

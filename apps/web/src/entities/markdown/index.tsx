import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
export function Markdown({ text }: {text:string}) {
  return <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{
    img: ({alt}) => <span className="image-placeholder">[Image: {alt || 'omitted'}]</span>,
    a: ({children}) => <span className="md-link">{children}</span>
  }}>{text}</ReactMarkdown></div>;
}
export function downloadText(text: string, name = 'output.md') {
  const url = URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

import {useState} from 'react';
import {researchResultSchema,searchResultSchema,publicUrlSchema} from '@circuits/contracts';
import type {Run} from '@circuits/contracts';
import {SurfaceDialog} from './text-editor/index.tsx';

export function ResearchViewer({run,nodeId,label="Research Viewer",responseNodeId,responseText}:{run?:Run;nodeId?:string;label?:string;responseNodeId?:string;responseText?:string}) {
  const [open,setOpen]=useState(false);
  const attempts=run?.attempts.filter(a=>!nodeId || a.nodeId===nodeId) ?? [];
  const records=attempts.flatMap(a=>Object.values(a.outputs ?? {}).flatMap(v=>{
    if(v.metadata?.sensitivity==='private') return [];
    const research=researchResultSchema.safeParse(v.value);
    if(research.success) return [research.data];
    const search=searchResultSchema.safeParse(v.value);
    if(a.component?.type==='core.research-history' && Array.isArray(v.value))
      return v.value.flatMap(item=>{const parsed=searchResultSchema.safeParse(item);return parsed.success?[{search:parsed.data,sources:[]}]:[];});
    return search.success ? [{search:search.data,sources:[]}] : [];
  }));
  const grouped=new Map<string,(typeof records)[number]>();
  for(const record of records) {
    const key=JSON.stringify(record.search);
    if((grouped.get(key)?.sources.length ?? -1)<=record.sources.length) grouped.set(key,record);
  }
  const distinct=[...grouped.values()];
  if(!distinct.length) return null;
  const response=responseText ?? run?.attempts.findLast(a=>a.nodeId===(responseNodeId ?? 'model-assistant') && a.status==='succeeded')?.outputs?.response?.value;
  const citations=typeof response==='string' ? [...new Map(distinct.flatMap(r=>r.search.hits).filter(h=>response.includes(h.url)).map(h=>[h.url,h])).values()] : [];
  return <><button className="research-open" onClick={()=>setOpen(true)}>{label}</button>
    {!!citations.length && <div aria-label="Cited sources">{citations.map(h=><p key={h.url}><a href={h.url} target="_blank" rel="noreferrer noopener">{h.title}</a></p>)}</div>}
    {open && <SurfaceDialog title="Research Viewer" onClose={()=>setOpen(false)}>
      {distinct.map((r,i)=><section key={i}><h3>{r.search.query}</h3>
        <p>{r.search.provider==='brave'?'Brave':'SearXNG'} · {r.search.domain ?? 'All sites'} · {r.search.after ?? 'Any date'} – {r.search.before ?? 'Any date'} · limit {r.search.limit}</p>
        {r.search.warnings.map(w=><p role="status" key={w}>{w}</p>)}
        {!r.search.hits.length && <p>No results.</p>}
        {r.search.hits.map((hit,j)=>{
          const source=r.sources.find(s=>s.hit.url===hit.url);
          // Context may pass through a merge before reaching inference.
          // Compare the committed document hashes with the actual request inputs.
          const documents=run?.attempts.flatMap(a=>Object.values(a.outputs ?? {}).flatMap(v=>
            v.type==='context' && Array.isArray(v.value) ? v.value.filter(d=>
              typeof d==='object' && d && typeof d.text==='string' && d.text.includes('URL: '+hit.url+'\n')) : [])) ?? [];
          const delivered=!!documents.length && run?.attempts.some(a=>!!a.request && (a.inputs.context ?? []).some(v=>
            Array.isArray(v.value) && v.value.some(d=>documents.some(doc=>d?.sourceId===doc.sourceId && d?.contentHash===doc.contentHash))));
          return <article key={j}><h4>{publicUrlSchema.safeParse(hit.url).success?<a href={hit.url} target="_blank" rel="noreferrer noopener">{hit.title}</a>:hit.title}</h4>
            <p>{hit.source} · {hit.published ?? (hit.pageDate?'Page date '+hit.pageDate:'Date unknown')} · {source?.status ?? 'Search result'} · {delivered?'Included in model request':'No recorded model request using this source'}</p>
            <details><summary>{source?.status==='read'?'Read page text':'Search snippet'}</summary><pre>{source?.text ?? hit.description}</pre></details>
            {source?.truncated && <p>Page text truncated for context.</p>}
            {source?.error && <p role="status">{source.error}</p>}
          </article>;
        })}
      </section>)}
    </SurfaceDialog>}
  </>;
}

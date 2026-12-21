import {request as httpRequest} from 'node:http';
import {request as httpsRequest} from 'node:https';
import {z} from 'zod';
import {publicUrlSchema,searchConfigSchema,searchEndpointSchema,searchResultSchema} from '@circuits/contracts';
import type {SearchConfig,SearchResult} from '@circuits/contracts';
import {SafeError} from '../../shared/errors.ts';

const resultSchema=z.object({
  url:z.string(),title:z.string().nullish(),content:z.string().nullish(),
  publishedDate:z.string().nullish()
});
const responseSchema=z.object({
  results:z.array(resultSchema),unresponsive_engines:z.array(z.unknown()).optional()
});
const plain=(s:string)=>s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"')
  .replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();

export function normalizeSearxng(config:SearchConfig,raw:unknown):SearchResult {
  const c=searchConfigSchema.parse(config), data=responseSchema.parse(raw);
  const warnings:string[]=[];
  if(c.after || c.before) warnings.push('SearXNG time filtering depends on each engine. Known publication dates are checked locally.');
  if(data.unresponsive_engines?.length) {
    const names=[...new Set(data.unresponsive_engines.flatMap(entry=>{
      const name=Array.isArray(entry)?entry[0]:entry;
      return typeof name==='string' && name.trim()===name && /^[a-zA-Z0-9 _.-]{1,80}$/.test(name)?[name]:[];
    }))].slice(0,5);
    warnings.push(names.length?'Some search engines did not respond: '+names.join(', ')+'. Available results are shown.':
      'Some search engines did not respond. Available results are shown.');
  }
  const hits:SearchResult['hits']=[];
  for(const item of data.results) {
    if(!publicUrlSchema.safeParse(item.url).success) continue;
    const url=new URL(item.url),host=url.hostname.toLowerCase(),domain=c.domain?.toLowerCase();
    if(domain && host!==domain && !host.endsWith('.'+domain)) continue;
    const date=item.publishedDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    const published=date && z.iso.date().safeParse(date).success ? date : undefined;
    if(published && (c.after && published<c.after || c.before && published>c.before)) continue;
    if(hits.some(h=>h.url===url.href)) continue;
    if(!published && (c.after || c.before) && !warnings.some(w=>w.includes('Date unknown')))
      warnings.push('Date unknown for some results; the requested period could not be verified.');
    hits.push({title:plain(item.title ?? host).slice(0,1000),url:url.href,description:plain(item.content ?? '').slice(0,5000),source:host,...(published?{published}:{})});
    if(hits.length>=c.limit) break;
  }
  if(c.domain && data.results.length && !data.results.some(item=>{
    if(!publicUrlSchema.safeParse(item.url).success) return false;
    const host=new URL(item.url).hostname.toLowerCase(),domain=c.domain!.toLowerCase();
    return host===domain || host.endsWith('.'+domain);
  })) warnings.push('SearXNG returned no results from the requested domain '+c.domain+'. Off-domain results were excluded.');
  return searchResultSchema.parse({query:c.query,domain:c.domain || undefined,after:c.after,before:c.before,limit:c.limit,provider:'searxng',warnings,hits});
}

// Only the explicitly trusted base URL is contacted. Redirects are never followed.
export async function searchSearxng(endpoint:string,config:SearchConfig,signal:AbortSignal,now=new Date()):Promise<SearchResult> {
  const c=searchConfigSchema.parse(config);
  if(!c.query.trim()) throw new SafeError('WEB','Search query is empty',422);
  const url=new URL(searchEndpointSchema.parse(endpoint)+'/search');
  url.searchParams.set('q',(c.domain?'site:'+c.domain+' ':'')+c.query);
  url.searchParams.set('format','json');
  if(c.after) {
    const age=now.getTime()-Date.parse(c.after+'T00:00:00Z');
    const day=86400000;
    const range=age<=day?'day':age<=31*day?'month':age<=365*day?'year':undefined;
    if(range) url.searchParams.set('time_range',range);
  }
  const body=await requestSearxng(url,signal);
  signal.throwIfAborted();
  try {return normalizeSearxng(c,JSON.parse(body));}
  catch {throw new SafeError('WEB_JSON_INVALID','SearXNG did not return valid search JSON. Check the base URL and enable json in search.formats.',502);}
}

// SearXNG returns JSON HTTP 400 for an empty query when JSON is enabled.
// This checks availability without forwarding a query to upstream engines.
export async function checkSearxngReady(endpoint:string,signal:AbortSignal) {
  const url=new URL(searchEndpointSchema.parse(endpoint)+'/search');
  url.searchParams.set('format','json');
  const body=await requestSearxng(url,signal,true);
  try {
    const data=JSON.parse(body) as {error?:unknown;results?:unknown};
    if(data.error==='No query' || Array.isArray(data.results)) return;
  } catch {/* Report a clear readiness error below. */}
  throw new SafeError('WEB_JSON_INVALID','SearXNG did not confirm JSON availability. Check the base URL and search.formats.',422);
}

async function requestSearxng(url:URL,signal:AbortSignal,readiness=false):Promise<string> {
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(15000)]);
  const body=await new Promise<string>((resolve,reject)=>{
    const req=(url.protocol==='https:'?httpsRequest:httpRequest)(url,{method:'GET',signal:deadline,
      headers:{accept:'application/json','accept-encoding':'identity'}},res=>{
      if(res.statusCode!==200 && !(readiness && res.statusCode===400)) {
        res.destroy();
        reject(res.statusCode===403
          ? new SafeError('WEB_JSON_DISABLED','SearXNG rejected JSON access (HTTP 403). Enable json in search.formats or check server access rules.',422)
          : new SafeError('WEB_PROVIDER','SearXNG returned HTTP '+res.statusCode+'. Check the base URL and server logs.',502));
        return;
      }
      const limit=1024000;
      if(Number(res.headers['content-length'] ?? 0)>limit || res.headers['content-encoding'] && res.headers['content-encoding']!=='identity') {
        res.destroy();reject(new SafeError('WEB_PROVIDER','SearXNG response exceeds limits or uses unsupported encoding.',502));return;
      }
      const chunks:Buffer[]=[];let size=0;
      res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>limit) {res.destroy();reject(new SafeError('WEB_PROVIDER','SearXNG response exceeds size limit.',502));} else chunks.push(chunk);});
      res.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));
      res.on('error',()=>reject(new SafeError('WEB_NETWORK','SearXNG response was interrupted.',422)));
    });
    req.on('error',()=>reject(signal.aborted?signal.reason:new SafeError('WEB_NETWORK','Cannot reach SearXNG or the request timed out. Check the base URL and server.',422)));
    req.end();
  });
  return body;
}

import {lookup} from 'node:dns/promises';
import {request} from 'node:https';
import type {RequestOptions} from 'node:https';
import {isIP} from 'node:net';
import {z} from 'zod';
import {searchConfigSchema,searchResultSchema,publicUrlSchema} from '@circuits/contracts';
import type {SearchConfig,SearchResult,SearchProvider} from '@circuits/contracts';
import type {Store} from '../../shared/store.ts';
import {SafeError} from '../../shared/errors.ts';

export interface ResearchGateway {
  configured?(provider?:SearchProvider):boolean;
  checkReady?(provider:SearchProvider,signal:AbortSignal):Promise<void>;
  describe?(provider?:SearchProvider):{provider:SearchProvider;endpoint:string;configured:boolean};
  search(config:SearchConfig,signal:AbortSignal):Promise<SearchResult>;
  read(url:string,signal:AbortSignal):Promise<string>;
}
const fail=(message:string):never=>{throw new SafeError('WEB',message,422);};
export function publicIPv4(address:string):boolean {
  if(isIP(address)!==4) return false;
  const [a,b,c]=address.split('.').map(Number) as [number,number,number,number];
  return a>0 && a<224 && a!==10 && a!==127 && !(a===169 && b===254) &&
    !(a===172 && b>=16 && b<=31) && !(a===192 && (b===168 || b===0 || b===2 || b===88 && c===99)) &&
    !(a===100 && b>=64 && b<=127) && !(a===198 && (b===18 || b===19 || b===51 && c===100)) &&
    !(a===203 && b===0 && c===113);
}
// The caller must validate the address before using these connection options.
export function pinnedIPv4Options(address:string):Pick<RequestOptions,'family'|'lookup'> & {autoSelectFamily:false} {
  return {family:4,autoSelectFamily:false,lookup:(_host,_options,callback)=>callback(null,address,4)};
}
async function bounded<T>(promise:Promise<T>,signal:AbortSignal):Promise<T> {
  signal.throwIfAborted();
  return await new Promise<T>((resolve,reject)=>{
    const abort=()=>reject(signal.reason ?? new Error('Cancelled'));
    signal.addEventListener('abort',abort,{once:true});
    promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
  });
}
async function get(url:string,signal:AbortSignal,headers:Record<string,string>={},limit=512000):Promise<string> {
  const u=new URL(publicUrlSchema.parse(url));
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(15000)]);
  const addresses=await bounded(lookup(u.hostname,{all:true,family:4}),deadline).catch((error:NodeJS.ErrnoException)=>{
    if(signal.aborted) throw signal.reason;
    if(deadline.aborted) throw new SafeError('WEB_TIMEOUT','Public page DNS lookup timed out.',422);
    const code=typeof error.code==='string' && /^[A-Z0-9_]{1,80}$/.test(error.code)?' ('+error.code+')':'';
    throw new SafeError('WEB_DNS','Public page DNS lookup failed'+code+'.',422);
  });
  if(!addresses.length || addresses.some(a=>!publicIPv4(a.address))) return fail('Only public IPv4 destinations are allowed');
  const address=addresses[0]!.address;
  return await new Promise<string>((resolve,reject)=>{
    // Node 24 may request an array from lookup when automatic family selection
    // is enabled. This connection is pinned to one validated IPv4 address.
    const req=request(u,{method:'GET',...pinnedIPv4Options(address),headers:{'accept-encoding':'identity',...headers},signal:deadline},res=>{
      if(res.statusCode!==200) {res.destroy();reject(new SafeError('WEB_HTTP','HTTP '+res.statusCode,422,{httpStatus:res.statusCode}));return;}
      if(Number(res.headers['content-length'] ?? 0)>limit || res.headers['content-encoding'] && res.headers['content-encoding']!=='identity') {
        res.destroy();reject(new SafeError('WEB','Document exceeds limits or uses unsupported encoding',422));return;
      }
      const chunks:Buffer[]=[];let size=0;
      res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>limit) {res.destroy();reject(new SafeError('WEB','Document exceeds size limit',422));} else chunks.push(chunk);});
      res.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));
      res.on('error',()=>reject(new SafeError('WEB','Source read failed',422)));
    });
    req.on('error',(error:NodeJS.ErrnoException)=>{
      if(signal.aborted) {reject(signal.reason);return;}
      if(deadline.aborted) {reject(new SafeError('WEB_TIMEOUT','Public page request timed out.',422));return;}
      const code=typeof error.code==='string' && /^[A-Z0-9_]{1,80}$/.test(error.code)?error.code:undefined;
      const tls=!!code && /^(ERR_TLS_|CERT_|UNABLE_TO_|DEPTH_ZERO_)/.test(code);
      reject(new SafeError(tls?'WEB_TLS':'WEB_NETWORK',
        (tls?'Public page TLS verification failed':'Public page connection failed')+(code?' ('+code+')':'')+'.',422));
    });req.end();
  });
}
const braveSchema=z.object({web:z.object({results:z.array(z.object({
  title:z.string().optional(),url:z.string(),description:z.string().nullish(),page_age:z.string().nullish()
})).optional()}).optional()});
const plain=(s:string)=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ')
  .replace(/<[^>]*>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' ','&#39;':"'"}[x] ?? x) )
  .replace(/\s+/g,' ').trim();
export function normalizeSearch(config:SearchConfig,raw:unknown):SearchResult {
  const c=searchConfigSchema.parse(config), parsed=braveSchema.parse(raw);
  const warnings:string[]=c.after || c.before ? ['Brave filters by page age, which may be the last modification date.'] : [];const hits:SearchResult['hits']=[];
  for(const item of parsed.web?.results ?? []) {
    if(!publicUrlSchema.safeParse(item.url).success) continue;
    const url=new URL(item.url), host=url.hostname.toLowerCase(), domain=c.domain?.toLowerCase();
    if(domain && host!==domain && !host.endsWith('.'+domain)) continue;
    const date=item.page_age?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    const pageDate=date && z.iso.date().safeParse(date).success ? date : undefined;
    if(pageDate && (c.after && pageDate<c.after || c.before && pageDate>c.before)) continue;
    if(!pageDate && (c.after || c.before) && !warnings.includes('Page date unknown for some results; period could not be verified.'))
      warnings.push('Page date unknown for some results; period could not be verified.');
    if(hits.some(h=>h.url===url.href)) continue;
    hits.push({title:plain(item.title ?? host).slice(0,1000),url:url.href,description:plain(item.description ?? '').slice(0,5000),source:host,...(pageDate?{pageDate}:{})});
    if(hits.length>=c.limit) break;
  }
  return searchResultSchema.parse({query:c.query,domain:c.domain || undefined,after:c.after,before:c.before,limit:c.limit,provider:'brave',warnings,hits});
}
export function braveHttpError(status?:number):SafeError {
  if(status===401 || status===403) return new SafeError('WEB_KEY','Brave rejected the search key. Configure a valid key and retry.',422);
  if(status===429) return new SafeError('WEB_RATE','Brave search rate limit reached. Wait before retrying.',429);
  return new SafeError('WEB_PROVIDER','Brave Search returned an error. Try again later.',502);
}
export class BraveResearchGateway implements ResearchGateway {
  constructor(private store:Store) {}
  settings() {
    const row=this.store.db.prepare('SELECT secret FROM research_provider WHERE id=1').get() as {secret:string}|undefined;
    return {provider:'brave',endpoint:'https://api.search.brave.com',configured:!!row};
  }
  configured() {return this.settings().configured;}
  configure(key:string|null) {
    if(key===null) this.store.db.prepare('DELETE FROM research_provider WHERE id=1').run();
    else this.store.db.prepare('INSERT OR REPLACE INTO research_provider VALUES (1,?)').run(this.store.encrypt(key,'research-brave','https://api.search.brave.com'));
    return this.settings();
  }
  async search(config:SearchConfig,signal:AbortSignal) {
    const c=searchConfigSchema.parse(config);
    if(!c.query.trim()) return fail('Search query is empty');
    const row=this.store.db.prepare('SELECT secret FROM research_provider WHERE id=1').get() as {secret:string}|undefined;
    if(!row) throw new SafeError('WEB_SETUP','Configure Brave Search before running research.',422);
    const key=this.store.decrypt(row.secret,'research-brave','https://api.search.brave.com');
    const url=new URL('https://api.search.brave.com/res/v1/web/search');
    url.searchParams.set('q',(c.domain?'site:'+c.domain+' ':'')+c.query);
    url.searchParams.set('count',String(c.limit));
    url.searchParams.set('text_decorations','false');
    url.searchParams.set('spellcheck','false');
    if(c.after || c.before) {
      const after=c.after ?? '1970-01-01',before=c.before ?? new Date().toISOString().slice(0,10);
      url.searchParams.set('freshness',after+'to'+before);
    }
    let body:string;
    try {body=await get(url.href,signal,{'accept':'application/json','x-subscription-token':key});}
    catch(e) {
      if(e instanceof SafeError && e.code==='WEB_HTTP') {
        throw braveHttpError(e.diagnostic?.httpStatus);
      }
      throw e;
    }
    try {return normalizeSearch(c,JSON.parse(body));} catch {throw new SafeError('WEB_PROVIDER','Brave Search returned an invalid response.',502);}
  }
  async read(url:string,signal:AbortSignal) {
    const body=await get(url,signal,{'accept':'text/html,text/plain'});
    const text=plain(body);
    if(!text) return fail('No readable text');
    return text;
  }
}

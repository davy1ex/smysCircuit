import {z} from 'zod';

export const publicUrlSchema=z.string().max(2048).url().refine(s=>{
  try {const u=new URL(s);return u.protocol==='https:' && !u.username && !u.password && (!u.port || u.port==='443');} catch {return false;}
},'Expected an HTTPS URL without credentials');
export const domainSchema=z.string().max(253).regex(/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i);
export const searchProviderSchema=z.enum(['brave','searxng']);
export type SearchProvider=z.infer<typeof searchProviderSchema>;
export const searchConfigSchema=z.object({
  provider:searchProviderSchema.optional(),query:z.string().max(1000),domain:z.string().max(253).refine(v=>!v || domainSchema.safeParse(v).success).optional(),
  after:z.iso.date().optional(),before:z.iso.date().optional(),limit:z.number().int().min(1).max(20)
}).strict().refine(v=>!v.after || !v.before || v.after<=v.before,'Invalid date range');
export const searchHitSchema=z.object({
  title:z.string().max(1000),url:publicUrlSchema,description:z.string().max(5000),
  source:z.string().max(253),published:z.iso.date().optional(),pageDate:z.iso.date().optional()
}).strict();
export const searchResultSchema=z.object({
  query:z.string().max(1000),domain:domainSchema.optional(),after:z.iso.date().optional(),before:z.iso.date().optional(),
  limit:z.number().int().min(1).max(20),provider:searchProviderSchema,warnings:z.array(z.string().max(500)).max(20),
  hits:z.array(searchHitSchema).max(20)
}).strict();
export const inspectedSourceSchema=z.object({
  hit:searchHitSchema,status:z.enum(['read','failed','skipped']),text:z.string().max(50000).optional(),truncated:z.boolean().optional(),
  error:z.string().max(500).optional()
}).strict().refine(v=>v.status==='read' ? typeof v.text==='string' : v.text===undefined);
export const researchResultSchema=z.object({
  search:searchResultSchema,sources:z.array(inspectedSourceSchema).max(20)
}).strict();
export type SearchConfig=z.infer<typeof searchConfigSchema>;
export type SearchResult=z.infer<typeof searchResultSchema>;
export type ResearchResult=z.infer<typeof researchResultSchema>;
export const SEARCH_RESULT='core.web-search-result@1.0.0', RESEARCH_RESULT='core.research-result@1.0.0';

// A conservative lexical check for workflows that explicitly enable it.
// It preserves provider order and never fabricates or rewrites a result.
export function matchSearchTerms(result:SearchResult):SearchResult {
  const terms=(s:string)=>new Set((s.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(t=>t.length>=2 && /\p{L}/u.test(t)));
  const query=terms(result.query),minimum=Math.max(1,Math.ceil(query.size/2));
  const hits=result.hits.filter(hit=>{
    const words=terms(hit.title+' '+hit.description);
    return query.size>0 && [...query].filter(t=>words.has(t)).length>=minimum;
  });
  const removed=result.hits.length-hits.length;
  return removed?{...result,hits,warnings:[...result.warnings.slice(0,19),
    removed+' results omitted by the configured word-match check.']} : result;
}
export const chatSearchSchema=z.object({
  provider:searchProviderSchema.optional(),
  domain:domainSchema.optional(),after:z.iso.date().optional(),before:z.iso.date().optional(),
  limit:z.number().int().min(1).max(20),maxPages:z.number().int().min(1).max(8)
}).strict().refine(v=>!v.after || !v.before || v.after<=v.before,'Invalid date range');
export type ChatSearch=z.infer<typeof chatSearchSchema>;
export function chatSearchFromText(text:string,now=new Date()):ChatSearch {
  const after=new Date(now);after.setUTCFullYear(after.getUTCFullYear()-2);
  const domain=text.match(/(?:site:|(?:only\s+(?:on|in)|search)\s+)([a-z0-9.-]+\.[a-z]{2,63})\b/i)?.[1]?.toLowerCase()
    ?? (/\breddit\b/i.test(text)?'reddit.com':undefined);
  return {limit:5,maxPages:3,...(domain && domainSchema.safeParse(domain).success?{domain}:{}),
    ...(/(?:last|past)\s+(?:two|2)\s+years|(?:последни[ехе]|за)\s+(?:два|2)\s+года/i.test(text)?{after:after.toISOString().slice(0,10),before:now.toISOString().slice(0,10)}:{})};
}

// A configured search endpoint may be local. Page URLs use the separate publicUrlSchema.
export const searchEndpointSchema=z.string().max(2048).transform((value,ctx)=>{
  try {
    const url=new URL(value.trim());
    if(!['http:','https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
      throw new Error();
    return url.href.replace(/\/+$/,'');
  } catch {
    ctx.addIssue({code:'custom',message:'Enter an HTTP or HTTPS base URL without credentials, query or fragment.'});
    return z.NEVER;
  }
});
export type ResearchStatus={provider:SearchProvider;endpoint:string;configured:boolean;
  brave:{configured:boolean};searxng:{endpoint:string;configured:boolean;jsonStatus:'untested'|'available'|'disabled'|'unavailable'|'invalid';message?:string}};

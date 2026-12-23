import {z} from 'zod';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {searchConfigSchema,searchProviderSchema,searchResultSchema,researchResultSchema,SEARCH_RESULT,RESEARCH_RESULT,makeContextDocument,RESEARCH_QUERY,researchQuerySchema,boundedResearchQuery,NUMBER,conversationContent,matchSearchTerms} from '@circuits/contracts';
import {componentDoc} from './documentation.ts';

const config=z.object({provider:z.enum(['default','brave','searxng']).optional(),query:z.string().max(1000),domain:z.string().max(253),after:z.string(),before:z.string(),limit:z.number().int().min(1).max(20),matchQuery:z.boolean().optional()}).strict()
  .refine(({matchQuery:_,...v})=>searchConfigSchema.safeParse({...v,provider:v.provider==='default'?undefined:v.provider,domain:v.domain || undefined,after:v.after || undefined,before:v.before || undefined}).success);
export const webSearch:ComponentDefinition={
  manifest:{typeId:'core.web-search',version:'1.0.0',label:'Web Search',category:'Research',behavior:'network',capabilities:['web-search'],
    description:'Search the web with the selected search provider. Connected text overrides the configured query.',
    documentation:componentDoc(['web','search','research'],['Connect Web Search to Inspect Sources. Connect previous results to reuse an identical search.'],['Configure the selected provider in Models & Providers. Unknown dates remain unverified.'],['Sends new queries to the configured search endpoint.']),
    inputs:[{id:'query',type:'text',description:'Optional search query override.'},{id:'request',type:RESEARCH_QUERY,description:'Optional validated model search request.'},{id:'previous',type:SEARCH_RESULT,description:'Optional previous results. An identical request reuses this evidence without another search.'}],
    outputs:[{id:'results',type:SEARCH_RESULT,description:'Attributed search snippets and effective filters.'}],
    defaults:{provider:'default',query:'',domain:'',after:'',before:'',limit:5},
    fields:[{key:'provider',label:'Search provider',kind:'mode',options:['default','brave','searxng'],help:'Default uses the application search provider.'},{key:'query',label:'Query',kind:'text',overriddenBy:'query'},{key:'domain',label:'Domain',kind:'text',help:'Optional site filter. Empty searches the whole web. google.com restricts results to that site. Select the search provider separately.'},{key:'after',label:'From (YYYY-MM-DD)',kind:'text'},{key:'before',label:'Until (YYYY-MM-DD)',kind:'text'},{key:'limit',label:'Result limit',kind:'number',min:1,max:20},{key:'matchQuery',label:'Require word overlap',kind:'boolean',help:'Omit results with low overlap with the query. This can exclude relevant translations.'}],
    configSchema:{type:'object',properties:{provider:{type:'string',enum:['default','brave','searxng']},query:{type:'string'},domain:{type:'string'},after:{type:'string'},before:{type:'string'},limit:{type:'integer'},matchQuery:{type:'boolean'}},additionalProperties:false}},
  config,
  async execute(ctx) {
    if(!ctx.services.webSearch) throw new ComponentError('Web search unavailable');
    const c=config.parse(ctx.config),q=ctx.inputs.query?.[0];
    const proposed=ctx.inputs.request?.[0];
    if(proposed && q) throw new ComponentError('Connect either a query or a research request');
    let filters:import('@circuits/contracts').SearchConfig={query:q ? conversationContent(z.string().parse(q.value)) : c.query,domain:c.domain || undefined,after:c.after || undefined,before:c.before || undefined,limit:c.limit};
    if(proposed) {
      try {filters=boundedResearchQuery(researchQuerySchema.parse(proposed.value),filters);} catch(e) {throw new ComponentError(e instanceof Error?e.message:'Invalid search scope');}
    }
    const request=searchConfigSchema.parse({...filters,provider:c.provider && c.provider!=='default'?searchProviderSchema.parse(c.provider):undefined});
    const previous=ctx.inputs.previous?.[0];
    if(previous) {
      const old=searchResultSchema.parse(previous.value);
      const normalize=(s:string)=>s.trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
      if(normalize(old.query)===normalize(request.query) && (old.domain ?? '')===(request.domain ?? '') &&
        old.after===request.after && old.before===request.before && old.limit===request.limit &&
        (!request.provider || request.provider===old.provider))
        return {results:{type:SEARCH_RESULT,value:c.matchQuery?matchSearchTerms(old):old}};
    }
    const result=await ctx.services.webSearch(request,ctx.signal);
    return {results:{type:SEARCH_RESULT,value:c.matchQuery?matchSearchTerms(result):result}};
  }
};
export const inspectSources:ComponentDefinition={
  manifest:{typeId:'core.inspect-sources',version:'1.0.0',label:'Inspect Sources',category:'Research',behavior:'network',capabilities:['web-read'],
    description:'Read a bounded number of search results and prepare attributed model context.',
    documentation:componentDoc(['web','source','research'],['Connect Web Search results here and context to LLM Inference.'],['HTTPS public IPv4 only. Redirects are not followed.'],['Requests selected public pages.']),
    inputs:[{id:'results',type:SEARCH_RESULT,required:true,description:'Search results to inspect in order.'},{id:'selection',type:NUMBER,description:'Optional one-based source index.'}],
    outputs:[{id:'research',type:RESEARCH_RESULT,description:'Search results and individual read outcomes.'},{id:'context',type:'context',description:'Attributed text actually available to the model.'}],
    defaults:{maxPages:3},fields:[{key:'maxPages',label:'Maximum pages',kind:'number',min:1,max:8}],
    configSchema:{type:'object',properties:{maxPages:{type:'integer',minimum:1,maximum:8}},additionalProperties:false}},
  config:z.object({maxPages:z.number().int().min(1).max(8)}).strict(),
  async execute(ctx) {
    if(!ctx.services.webRead) throw new ComponentError('Source reading unavailable');
    const search=searchResultSchema.parse(ctx.inputs.results?.[0]?.value);
    const sources:import('@circuits/contracts').ResearchResult['sources']=[];
    const docs:import('@circuits/contracts').Context=[];
    const limit=Number(ctx.config.maxPages);
    const selected=ctx.inputs.selection?.[0]?.value;
    if(selected!==undefined && (typeof selected!=='number' || !Number.isInteger(selected) || selected<1))
      throw new ComponentError('Invalid source index');
    for(const [i,hit] of search.hits.entries()) {
      ctx.signal.throwIfAborted();
      if(selected!==undefined ? i+1!==selected : i>=limit) {sources.push({hit,status:'skipped'});continue;}
      let text:string;
      try {text=await ctx.services.webRead(hit.url,ctx.signal);}
      catch(e) {ctx.signal.throwIfAborted();if(typeof e==='object' && e && 'code' in e && e.code==='LIMIT') throw e; sources.push({hit,status:'failed',error:e instanceof Error?e.message.slice(0,500):'Read failed'});continue;}
      sources.push({hit,status:'read',text:text.slice(0,12000),...(text.length>12000?{truncated:true}:{})});
    }
    const research=researchResultSchema.parse({search,sources});
    if(selected!==undefined && Number(selected)>search.hits.length) {
      docs.push(await makeContextDocument({sourceId:'web:unavailable',label:'Source unavailable',sensitivity:'normal',
        text:'Requested source '+selected+' is unavailable. The search returned '+search.hits.length+' results.'}));
    }
    for(const [i,s] of sources.entries()) {
      // Only material explicitly present in this context is delivered to inference.
      if(s.status==='skipped') continue;
      const text='Source '+(i+1)+' · '+s.hit.title+'\nURL: '+s.hit.url+'\nSearch query: '+search.query+'\n'+
        (s.status==='read'?'Page text:\n'+s.text:'Search snippet only (page unavailable):\n'+s.hit.description);
      docs.push(await makeContextDocument({sourceId:'web:'+i,label:s.hit.title.slice(0,200),text,sensitivity:'normal'}));
    }
    return {research:{type:RESEARCH_RESULT,value:research},context:{type:'context',value:docs}};
  }
};
export const researchComponents=[webSearch,inspectSources];

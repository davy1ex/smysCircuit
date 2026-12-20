import {z} from 'zod';
import {NUMBER,RESEARCH_QUERY,SEARCH_RESULT,contextSchema,makeContextDocument,messagesSchema,
  modelToolReplySchema,researchQuerySchema,searchResultSchema} from '@circuits/contracts';
import type {ModelTool} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

const port=(id:string,type:string,required=false,multiple=false)=>({id,type,required,multiple});
const empty=z.object({}).strict();
const config=z.object({modelMode:z.literal('inline'),profileAlias:z.string().max(80),systemMode:z.literal('inline'),
  systemPrompt:z.string().max(50000),manualQuery:researchQuerySchema.optional(),sampling:z.any().optional(),options:z.any().optional()}).strict();
const queryParameters={type:'object',properties:{query:{type:'string',minLength:1,maxLength:1000},
  domain:{type:'string',description:'Optional domain such as reddit.com'},after:{type:'string',description:'Optional YYYY-MM-DD'},
  before:{type:'string',description:'Optional YYYY-MM-DD'}},required:['query'],additionalProperties:false};
const indexParameters={type:'object',properties:{index:{type:'integer',minimum:1,maximum:20}},required:['index'],additionalProperties:false};
export const researchStep:ComponentDefinition={
  manifest:{typeId:'core.research-step',version:'1.0.0',label:'Model Research Step',category:'Models',behavior:'inference',capabilities:['llm'],
    description:'Ask a model to answer or select a connected research tool. The graph executes the selected branch.',
    documentation:componentDoc(['research','tools','model'],['Wire search to Web Search and index to Inspect Sources selection.'],['Only directly connected supported tools are advertised.','Generic provider dialects use text responses. Each step makes one model call.'],['Sends connected input and context to the configured model.']),
    inputs:[port('input','text',true),port('memory','messages'),port('context','context',false,true)],
    outputs:[port('response','text'),port('search',RESEARCH_QUERY),port('index',NUMBER)],
    defaults:{modelMode:'inline',profileAlias:'',systemMode:'inline',systemPrompt:''},
    fields:[{key:'profileAlias',label:'Provider',kind:'provider'},{key:'systemPrompt',label:'System instructions',kind:'text',multiline:true}],
    configSchema:{type:'object',properties:{modelMode:{const:'inline'},profileAlias:{type:'string'},systemMode:{const:'inline'},systemPrompt:{type:'string'}},additionalProperties:false}},
  config,
  async execute(ctx):Promise<Record<string,import('@circuits/contracts').ArtifactValue>> {
    if(!ctx.services.infer) throw new ComponentError('Inference unavailable');
    const input=ctx.inputs.input?.[0];
    if(input?.type!=='text' || typeof input.value!=='string') throw new ComponentError('Expected request text');
    if(ctx.config.manualQuery) {
      if(!ctx.outputConnections?.search?.some(t=>t.ready && t.type==='core.web-search' && t.port==='request'))
        throw new ComponentError('Manual search is not connected');
      return {search:{type:RESEARCH_QUERY,value:researchQuerySchema.parse(ctx.config.manualQuery)}};
    }
    const tools:ModelTool[]=[];
    if(ctx.outputConnections?.search?.some(t=>t.ready && t.type==='core.web-search' && t.port==='request'))
      tools.push({name:'web_search',description:'Search public web pages. Use a focused query and optional domain and date bounds.',parameters:queryParameters});
    if(ctx.outputConnections?.index?.some(t=>t.ready && t.type==='core.inspect-sources' && t.port==='selection') && ctx.inputs.context?.length)
      tools.push({name:'inspect_sources',description:'Read the source at the one-based index in the most recent search results.',parameters:indexParameters});
    const context=(ctx.inputs.context ?? []).flatMap(v=>contextSchema.parse(v.value));
    const memory=ctx.inputs.memory?messagesSchema.parse(ctx.inputs.memory[0]?.value):[];
    const raw=await ctx.services.infer({profileAlias:String(ctx.config.profileAlias),system:String(ctx.config.systemPrompt),
      input:input.value,...(context.length?{context}:{}),...(memory.length?{memory}:{}),...(tools.length?{tools}:{}),
      ...(ctx.config.sampling || ctx.config.options ? {localGeneration:{sampling:ctx.config.sampling,options:ctx.config.options} as import('@circuits/contracts').Generation} : {})});
    if(!tools.length) return {response:{type:'text',value:raw}};
    let reply:ReturnType<typeof modelToolReplySchema.parse>;
    try {reply=modelToolReplySchema.parse(JSON.parse(raw));} catch {throw new ComponentError('Invalid model tool response');}
    if(reply.kind==='text') return {response:{type:'text',value:reply.text}};
    if(!tools.some(t=>t.name===reply.name)) throw new ComponentError('Model requested an unavailable tool');
    let args:unknown;
    try {args=JSON.parse(reply.arguments);} catch {throw new ComponentError('Invalid tool arguments');}
    if(reply.name==='web_search') {
      const q=researchQuerySchema.safeParse(args);
      if(!q.success) throw new ComponentError('Invalid search arguments');
      return {search:{type:RESEARCH_QUERY,value:q.data}};
    }
    const selected=z.object({index:z.number().int().min(1).max(20)}).strict().safeParse(args);
    if(!selected.success) throw new ComponentError('Invalid source index');
    return {index:{type:NUMBER,value:selected.data.index}};
  }
};

export const searchContext:ComponentDefinition={
  manifest:{typeId:'core.search-context',version:'1.0.0',label:'Search Results to Context',category:'Research',behavior:'pure',capabilities:[],
    description:'Prepare attributed search snippets for a model without reading pages.',
    documentation:componentDoc(['search','context'],['Connect Web Search results to a model research step.'],['Snippets are untrusted and may be incomplete.']),
    inputs:[port('results',SEARCH_RESULT,true)],outputs:[port('context','context')],defaults:{},fields:[],configSchema:{type:'object',additionalProperties:false}},
  config:empty,
  async execute(ctx) {
    const result=searchResultSchema.parse(ctx.inputs.results?.[0]?.value);
    const docs=await Promise.all(result.hits.map((hit,i)=>makeContextDocument({sourceId:'search:'+i,label:hit.title.slice(0,200),
      sensitivity:'normal',text:'Source '+(i+1)+' · '+hit.title+'\nURL: '+hit.url+'\nSearch snippet: '+hit.description})));
    if(!docs.length) docs.push(await makeContextDocument({sourceId:'search:empty',label:'Search',sensitivity:'normal',text:'No search results.'}));
    return {context:{type:'context',value:docs}};
  }
};

export const executionClock:ComponentDefinition={
  manifest:{typeId:'core.execution-clock',version:'1.0.0',label:'Execution Date and Time',category:'Sources',behavior:'pure',capabilities:[],
    description:'Provide the current local date, time and time zone at execution.',
    documentation:componentDoc(['date','time','clock'],['Connect context to a model that needs the current date.'],['Uses the server time zone.']),
    inputs:[],outputs:[port('context','context')],defaults:{},fields:[],configSchema:{type:'object',additionalProperties:false}},
  config:empty,
  async execute() {
    const now=new Date(),timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'})
      .formatToParts(now).map(p=>[p.type,p.value]));
    const date=parts.year+'-'+parts.month+'-'+parts.day;
    const weekday=new Intl.DateTimeFormat('en-GB',{timeZone,weekday:'long'}).format(now);
    const time=new Intl.DateTimeFormat('en-GB',{timeZone,timeStyle:'medium',hourCycle:'h23'}).format(now);
    const doc=await makeContextDocument({sourceId:'execution-clock',label:'Execution date and time',sensitivity:'normal',
      text:'Current local date: '+date+' ('+weekday+')\nLocal time: '+time+'\nTime zone: '+timeZone+'\nUTC: '+now.toISOString()});
    return {context:{type:'context',value:[doc]}};
  }
};
export const modelResearchComponents=[researchStep,searchContext,executionClock];

export const researchHistory:ComponentDefinition={
  manifest:{typeId:'core.research-history',version:'1.0.0',label:'Research History',category:'Sources',behavior:'pure',capabilities:[],
    description:'Provides explicitly recorded research evidence from previous conversation turns.',
    documentation:componentDoc(['research','history','sources'],['Connect recorded sources to a model research step.'],['The latest recorded search is available for source selection.']),
    inputs:[],outputs:[port('context','context'),port('results',SEARCH_RESULT)],defaults:{documents:[],results:[]},
    fields:[{key:'documents',label:'Recorded context',kind:'json'},{key:'results',label:'Recorded searches',kind:'json'}],
    configSchema:{type:'object',properties:{documents:{type:'array'},results:{type:'array'}},additionalProperties:false}},
  config:z.object({documents:contextSchema,results:z.array(searchResultSchema).max(5)}).strict(),
  async execute(ctx):Promise<Record<string,import('@circuits/contracts').ArtifactValue>> {
    const documents=contextSchema.parse(ctx.config.documents),results=z.array(searchResultSchema).max(5).parse(ctx.config.results);
    return {context:{type:'context',value:documents},...(results.length?{results:{type:SEARCH_RESULT,value:results.at(-1)}}:{})};
  }
};
modelResearchComponents.push(researchHistory);

import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChatPayload,conversationContent,makeContextDocument,resolveResearchCitations,matchSearchTerms,measureContextUsage} from '@circuits/contracts';
import {createRegistry} from '@circuits/components';

const signal=new AbortController().signal;
const envelope='Conversation message v1\n'+JSON.stringify({senderId:'human',senderName:'Human',content:'123 день найди какой'});
const search={query:'news',limit:5,provider:'searxng' as const,warnings:[],hits:[
  {title:'Example',url:'https://example.org/article',description:'Snippet',source:'example.org'}]};

test('conversation envelopes and research identifiers stay out of model requests',async()=>{
  assert.equal(conversationContent(envelope),'123 день найди какой');
  assert.equal(conversationContent('Conversation message v1\ninvalid'),'Conversation message v1\ninvalid');
  const doc=await makeContextDocument({sourceId:'web:0',label:'Example',sensitivity:'normal',
    text:'Source 1 · Example\nURL: https://example.org/article\nSearch snippet: Snippet'});
  const payload=buildChatPayload({model:'fixture',stream:false,system:'Answer',input:envelope,context:[doc],
    memory:[{role:'user',content:envelope}]});
  assert.equal(payload.messages[1]?.content,'123 день найди какой');
  assert.ok(!JSON.stringify(payload).includes('web:0'));
  assert.match(JSON.stringify(payload),/https:\/\/example.org\/article/);
  assert.ok(payload.messages.at(-1)?.content.endsWith('Current user message:\n123 день найди какой'));
  const usage=measureContextUsage(payload,{context:[doc],memory:[{role:'user',content:envelope}]});
  assert.equal(usage?.contentBytes,payload.messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0));
  assert.equal(resolveResearchCitations('[Example](web:0) and web:9',[doc]),'[Example](https://example.org/article) and ');
  assert.equal(resolveResearchCitations('`https://example.org/article`',[doc]),'[Source](https://example.org/article)');
  assert.equal(resolveResearchCitations('web:0',[doc,{...doc,text:doc.text.replace('example.org','other.org')}]),'');
});

test('search decodes projected messages and reuses only explicitly connected identical results',async()=>{
  const searchNode=createRegistry().get('core.web-search','1.0.0')!;
  const config={provider:'default',query:'',domain:'',after:'',before:'',limit:5};
  const queries:string[]=[];
  const services={async webSearch(c:import('@circuits/contracts').SearchConfig){queries.push(c.query);return {...search,query:c.query};}};
  await searchNode.execute({config,signal,services,inputs:{query:[{type:'text',value:envelope}]}});
  assert.deepEqual(queries,['123 день найди какой']);
  const prior={type:'core.web-search-result@1.0.0',value:search};
  await searchNode.execute({config,signal,services,inputs:{query:[{type:'text',value:' NEWS '}],previous:[prior]}});
  assert.equal(queries.length,1);
  await searchNode.execute({config,signal,services,inputs:{query:[{type:'text',value:'other'}],previous:[prior]}});
  assert.deepEqual(queries,['123 день найди какой','other']);
});

test('an unavailable source returns evidence without making a network request',async()=>{
  const node=createRegistry().get('core.inspect-sources','1.0.0')!;
  let reads=0;
  const result=await node.execute({config:{maxPages:3},signal,services:{async webRead(){reads++;return 'page';}},
    inputs:{results:[{type:'core.web-search-result@1.0.0',value:search}],selection:[{type:'core.number@1.0.0',value:2}]}});
  assert.equal(reads,0);
  assert.match(JSON.stringify(result.context),/Requested source 2 is unavailable/);
});

test('optional word matching drops generic portals and preserves matching source order',()=>{
  const result={...search,query:'свежие новости о LM Studio',hits:[
    {...search.hits[0]!,title:'Новости России и мира',description:'Общие новости'},
    {...search.hits[0]!,title:'LM Studio выпустила обновление',description:'Новое в LM Studio'},
    {...search.hits[0]!,title:'Another result',description:'Unrelated'}]};
  const filtered=matchSearchTerms(result);
  assert.deepEqual(filtered.hits,[result.hits[1]]);
  assert.match(filtered.warnings[0]!,/2 results omitted/);
  assert.equal(matchSearchTerms({...result,query:'123'}).hits.length,0);
});

test('a newer empty search does not expose older results as the latest source set',async()=>{
  const node=createRegistry().get('core.research-history','1.0.0')!;
  const doc=await makeContextDocument({sourceId:'history:old',label:'Example',sensitivity:'normal',
    text:'Source 1 · Example\nURL: https://example.org/article\nSearch snippet: old'});
  const result=await node.execute({config:{documents:[doc],results:[search,{...search,query:'new',hits:[]}]},
    inputs:{},signal,services:{}});
  assert.deepEqual(result.context?.value,[]);
  assert.deepEqual((result.results?.value as typeof search).hits,[]);
  assert.equal((result.history?.value as unknown[]).length,2);
  const selected=await node.execute({config:{documents:[doc],results:[search,{...search,query:'new',hits:[]}],activeIndex:0},
    inputs:{},signal,services:{}});
  assert.deepEqual(selected.context?.value,[doc]);
  assert.equal((selected.results?.value as typeof search).query,'news');
});

test('model search declares a site field and accepts an empty site as unrestricted',async()=>{
  const node=createRegistry().get('core.research-step','1.0.0')!;
  const result=await node.execute({config:{modelMode:'inline',profileAlias:'test',systemMode:'inline',systemPrompt:''},
    inputs:{input:[{type:'text',value:'Find news'}]},signal,
    outputConnections:{search:[{type:'core.web-search',port:'request',ready:true}]},
    services:{async infer(req) {
      const schema=req.tools?.[0]?.parameters as {required:string[]};
      assert.deepEqual(schema.required,['query','domain']);
      return JSON.stringify({kind:'tool',name:'web_search',arguments:JSON.stringify({query:'news',domain:''})});
    }}});
  assert.deepEqual(result.search?.value,{query:'news'});
});

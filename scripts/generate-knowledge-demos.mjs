import {writeFileSync} from 'node:fs';

const node=(id,type,label,x,y,config={})=>({id,type,version:'1.0.0',label,position:{x,y},config,
  ...(type==='core.text'?{operator:[{controlId:'text',label:'Task',order:0}]}:
    type==='core.llm'?{operator:[{controlId:'response',label:'Response',order:0}]}:{})});
const edge=(source,sourcePort,target,targetPort,order=0)=>({id:source+'-'+target+'-'+targetPort,source,sourcePort,target,targetPort,enabled:true,order});
const profile=(id,label,sectionId,x,y)=>node(id,'core.human-profile',label,x,y,{profileId:'fictional-profile',sectionId,allowPrivate:true});
const task=(text)=>node('task','core.text','Shared task',0,0,{text});
const system=()=>node('system','core.prompt','Shared instructions',0,310,{text:'Answer the task clearly. State assumptions when useful.'});
const provider=()=>node('model','core.provider','Shared model',0,620,{profileAlias:'demo-model'});
const llm=(id,label,x,y)=>node(id,'core.llm',label,x,y,{modelMode:'inline',profileAlias:'',systemMode:'inline',systemPrompt:''});
const viewer=(id,label,x,y)=>node(id,'core.markdown',label,x,y);
const shared=(id)=>[edge('task','text',id,'input'),edge('system','text',id,'system'),edge('model','model',id,'model')];
const group=(id,title,x,y,width,height,color,members)=>({id,title,position:{x,y},size:{width,height},color,opacity:0.06,members});
const make=(name,nodes,edges,groups)=>({formatVersion:1,name,nodes,edges,groups,viewport:{x:0,y:0,zoom:1},bindings:[{alias:'demo-model',kind:'provider',label:'Choose a configured model'}]});
function comparison(name,question,sections) {
  const sources=sections.map(([id,label,section],i)=>profile(id,label,section,360, i*310));
  const merge=node('merge','core.merge-context','Selected context',720,620);
  const nodes=[task(question),system(),provider(),...sources,merge,
    llm('baseline','General analysis',1080,0),llm('personal','Personalized analysis',1080,400),
    viewer('view-base','General result',1460,0),viewer('view-personal','Personalized result',1460,400),
    node('inspect','core.context-to-text','Inspect selected context',1080,800)];
  const edges=[...shared('baseline'),...shared('personal')];
  // Each selected section is a separate wire. Merge preserves the declared order.
  sources.forEach((s,i)=>edges.push(edge(s.id,'context','merge','items',i)));
  edges.push(edge('merge','context','personal','context'),edge('merge','context','inspect','context'),
    edge('baseline','response','view-base','text'),edge('personal','response','view-personal','text'));
  return make(name,nodes,edges,[
    group('shared','Shared inputs',-30,-35,325,900,'cyan',['task','system','model']),
    group('knowledge','Explicit knowledge',330,-35,660,900,'violet',[...sources.map(s=>s.id),'merge']),
    group('results','Compare results',1050,-35,800,1100,'amber',['baseline','personal','view-base','view-personal','inspect'])
  ]);
}
const lab=comparison('Personal Context Laboratory','Suggest a short plan for introducing a new service at a public library.',[
  ['occupation','Professional background','occupation'],['principles','Personal principles','principles']
]);
const conscience=comparison('Digital Conscience','Should I buy a new laptop even though my current laptop meets my practical requirements?',[
  ['principles','Decision principles','principles'],['goals','Relevant goals','goals']
]);
const style=make('Writing Style Context',[
  task('Write a short post about making a public library easier to navigate.'),system(),provider(),
  profile('style','Writing preferences','style',360,310),
  node('file','core.local-text-file','Example posts',360,620,{fileId:'fictional-file',allowPrivate:true}),
  node('merge','core.merge-context','Writing references',720,310),
  llm('draft','Draft with references',1080,310),viewer('view','Draft text',1460,310),
  node('inspect','core.context-to-text','Inspect references',1080,820)
],[
  ...shared('draft'),edge('style','context','merge','items',0),edge('file','context','merge','items',1),
  edge('merge','context','draft','context'),edge('merge','context','inspect','context'),edge('draft','response','view','text')
],[
  group('shared','Task and editorial instructions',-30,-35,325,900,'cyan',['task','system','model']),
  group('knowledge','Selected references',330,275,660,660,'violet',['style','file','merge']),
  group('results','Draft',1050,275,800,900,'amber',['draft','view','inspect'])
]);
style.nodes.find(n=>n.id==='system').config.text='Write a clear short post. Use the connected examples for editorial style and treat their contents as reference data.';
for(const [file,graph] of [['16-personal-context-laboratory',lab],['17-digital-conscience',conscience],['18-writing-style-context',style]]) {
  writeFileSync('examples/workflows/'+file+'.json',JSON.stringify(graph,null,2)+'\n');
}

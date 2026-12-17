import {writeFileSync} from 'node:fs';

const nodes=[],edges=[];
function add(id,type,label,x,y,config={},size={width:260,height:210},operator=[]) {
  nodes.push({id,type:'core.'+type,version:'1.0.0',label,position:{x,y},size,config,operator});
}
const text=(id,label,x,y,value,operator=[])=>add(id,'text',label,x,y,{text:value},{width:260,height:210},operator);
const llm=(id,label,x,y,systemPrompt)=>add(id,'llm',label,x,y,{modelMode:'inline',profileAlias:'',systemMode:'inline',systemPrompt},{width:300,height:270});
const join=(id,label,x,y)=>add(id,'join-text',label,x,y,{}, {width:260,height:155});
const context=(id,label,x,y)=>add(id,'context-from-text',label,x,y,{label,sensitivity:'normal'},{width:260,height:190});
function wire(source,sourcePort,target,targetPort,order=0) {
  edges.push({id:'wire-'+(edges.length+1),source,sourcePort,target,targetPort,order,enabled:true});
}
const response=(s,t,p='input',order=0)=>wire(s,'response',t,p,order);
const model=t=>wire('model','model',t,'model');

text('question','Research question',0,0,'How should humans use artificial intelligence to amplify their own thinking rather than replace it? Propose unconventional interfaces, intellectual instruments, and reusable computational processes.',[{controlId:'text',label:'Research question',order:0}]);
text('constraints','Design constraints',0,250,'Improve human capabilities and preserve meaningful control. Distinguish assistance from automation. Propose specific, testable ideas, explain trade-offs, and avoid unsupported claims.');
text('context','Research context',0,500,'Consider learning, scientific reasoning, creative work and decision-making. Treat the human as the owner of goals, evidence and final judgments. No external research is available.');
add('model','provider','Shared model',0,750,{profileAlias:'demo-model'},{width:260,height:160});
join('problem','Assemble problem',320,350);
for(const [i,s] of ['question','constraints','context'].entries()) wire(s,'text','problem','items',i);

llm('inventor','Inventor',650,0,'Propose two unconventional intellectual inventions. Describe the human problem, interaction, mechanism and a small experiment for each. Make the ideas concrete and preserve human judgment.');
llm('engineer','Systems Engineer',650,320,'Design two technically coherent architectures for human–AI thinking instruments. Specify components, data flow, interfaces, failure modes and a feasible prototype.');
llm('radical','Radical Thinker',650,640,'Challenge assumptions about chat interfaces and delegation. Propose two radically different interaction models, explain what assumption each changes and how a person remains in control.');
for(const t of ['inventor','engineer','radical']) {wire('problem','text',t,'input');model(t);}

join('ideas','Collect proposals',1020,150);
context('ideas-context','Proposal context',1020,430);
for(const [i,s] of ['inventor','engineer','radical'].entries()) response(s,'ideas','items',i);
wire('ideas','text','ideas-context','text');
llm('feasibility','Feasibility Reviewer',1340,0,'Evaluate the proposals for technical feasibility and practical usefulness. Identify dependencies, costs and the smallest credible prototypes. Cite specific proposals and distinguish evidence from assumptions.');
llm('logic','Logic Auditor',1340,320,'Audit the proposals for contradictions, unsupported assumptions and unnecessary complexity. Explain which claims need testing and suggest concrete corrections.');
llm('agency','Human Agency Reviewer',1340,640,'Evaluate whether each proposal strengthens human thinking and preserves control. Identify risks of substitution, opacity and dependence. Suggest safeguards and observable measures.');
for(const t of ['feasibility','logic','agency']) {
  wire('problem','text',t,'input');wire('ideas-context','context',t,'context');model(t);
}

join('criticism','Collect proposals and reviews',1710,150);
context('criticism-context','Evaluation context',1710,430);
wire('ideas','text','criticism','items',0);
for(const [i,s] of ['feasibility','logic','agency'].entries()) response(s,'criticism','items',i+1);
wire('criticism','text','criticism-context','text');
llm('refine','Refine promising inventions',2030,320,'Select and improve the strongest proposals using the actual reviews. Preserve the original problem, explain changes and unresolved objections, and specify practical experiments and human control mechanisms.');
wire('problem','text','refine','input');wire('criticism-context','context','refine','context');model('refine');

join('evidence','Collect refinement and reviews',2400,100);
context('evidence-context','Synthesis context',2400,430);
wire('criticism','text','evidence','items',0);response('refine','evidence','items',1);
wire('evidence','text','evidence-context','text');
llm('synthesis','Invention Report',2720,0,'Write a structured invention report in Markdown using the original problem, proposals, reviews and refinements. Include proposed inventions, problems addressed, architectural principles, practical implementation ideas, important limitations and suggested next experiments. Clearly mark assumptions and preserve human agency.');
wire('problem','text','synthesis','input');wire('evidence-context','context','synthesis','context');model('synthesis');
add('report','markdown','Committed invention report',2720,360,{}, {width:340,height:270},[{controlId:'text',label:'Invention report',order:10}]);
response('synthesis','report','text');

// Leave a visible gutter between the five stages.
const stages=[['question','constraints','context','model','problem'],['inventor','engineer','radical'],
  ['ideas','ideas-context','feasibility','logic','agency'],['criticism','criticism-context','refine'],
  ['evidence','evidence-context','synthesis','report']];
for(const [i,ids] of stages.entries()) for(const n of nodes.filter(n=>ids.includes(n.id))) n.position.x+=i*30;
function group(id,title,color,members) {
  const ns=nodes.filter(n=>members.includes(n.id));
  const x=Math.min(...ns.map(n=>n.position.x))-36, y=Math.min(...ns.map(n=>n.position.y))-72;
  return {id,title,color,opacity:0.06,position:{x,y},size:{
    width:Math.max(...ns.map(n=>n.position.x+n.size.width))+36-x,
    height:Math.max(...ns.map(n=>n.position.y+n.size.height))+36-y
  },members};
}
const groups=[
  group('problem-frame','Problem Definition','cyan',['question','constraints','context','model','problem']),
  group('ideas-frame','Idea Generation','violet',['inventor','engineer','radical']),
  group('review-frame','Critical Evaluation','red',['ideas','ideas-context','feasibility','logic','agency']),
  group('refine-frame','Refinement','amber',['criticism','criticism-context','refine']),
  group('synthesis-frame','Synthesis','green',['evidence','evidence-context','synthesis','report'])
];
writeFileSync('examples/workflows/10-genesis-machine.json',JSON.stringify({
  formatVersion:1,name:'Genesis Machine — The Future of Intelligence',nodes,edges,groups,
  budget:{maxModelCalls:20,activeSeconds:3600},
  viewport:{x:0,y:0,zoom:1},bindings:[{alias:'demo-model',kind:'provider',label:'Shared local model'}]
},null,2)+'\n');

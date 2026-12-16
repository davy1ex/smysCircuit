import {writeFileSync} from 'node:fs';

const nodes=[], edges=[];
function node(id,type,label,x,y,config,size,operator) {
  nodes.push({id,type:'core.'+type,version:'1.0.0',label,position:{x,y},config,...(size?{size}:{}),...(operator?{operator}: {})});
}
const text=(id,label,x,y,value,operator)=>node(id,'text',label,x,y,{text:value},{width:260,height:240},operator);
const llm=(id,label,x,y,prompt)=>node(id,'llm',label,x,y,{modelMode:'inline',profileAlias:'',systemMode:'inline',systemPrompt:prompt},{width:300,height:360},[]);
const adapter=(id,type,label,x,y,config={})=>node(id,type,label,x,y,config,{width:250,height:160});
function wire(source,sourcePort,target,targetPort,order=0) {
  edges.push({id:'wire-'+(edges.length+1),source,sourcePort,target,targetPort,enabled:true,order});
}
const out=(s,t,p='input',order=0)=>wire(s,'response',t,p,order);
const model=t=>wire('model','model',t,'model');
text('task','Task and circumstances',0,0,'A fictional friend has arrived 20–40 minutes late to four of our last five dinners. They usually text after the agreed time. I have not asked why. Assess how to handle the next dinner.',[{controlId:'text',label:'Task and circumstances',order:0}]);
text('interpretation','Operator interpretation',0,420,'I interpret the repeated lateness as a sign that my time is being taken for granted.');
text('preference','Preferred conclusion',0,840,'I would prefer to set a firm start time and begin dinner without waiting.');
node('model','provider','Shared model',0,1260,{profileAlias:'demo-model'},{width:260,height:160});
adapter('opinion','join-text','Collect interpretation and preference',380,620);
adapter('opinion-context','context-from-text','Opinion context',760,530,{label:'Operator interpretation and preference',sensitivity:'normal'});
llm('advocate','Advocate',1160,0,'Construct the strongest reasonable argument supporting the operator’s preferred conclusion. Label the argument Advocate. Distinguish facts from assumptions and avoid inventing evidence.');
llm('critic','Critic',1660,0,'Critique the Advocate’s argument. Identify weaknesses, missing evidence and alternative explanations. Label the response Critic.');
llm('analyst','Independent Analyst',1160,1020,'Analyze the situation independently using the supplied circumstances. Consider multiple explanations and options. Label the response Independent Analyst and distinguish facts from assumptions.');
llm('reviewer','Independent Reviewer',1660,1020,'Review the independent analysis for weak reasoning, unsupported assumptions and missing evidence. Label the response Independent Reviewer.');
adapter('comparison','join-text','Collect branch reports',2140,450);
llm('auditor','Logic Auditor',2520,450,'Compare the Advocate, Critic, Independent Analyst and Independent Reviewer reports. Identify contradictions, unsupported assumptions and differences in reasoning. Label the response Logic Audit.');
adapter('reports-context','context-from-text','Branch reports context',2900,900,{label:'Branch reports',sensitivity:'normal'});
llm('director','Director',3300,450,'Synthesize the arguments, criticisms and logic audit into a final assessment in Markdown. Distinguish evidence from assumptions, acknowledge unresolved uncertainty and suggest a practical next step. Do not force a verdict.');
node('result','markdown','Final assessment',3710,450,{}, {width:340,height:360},[{controlId:'text',label:'Final assessment',order:10}]);
wire('interpretation','text','opinion','items',0);wire('preference','text','opinion','items',1);
wire('opinion','text','opinion-context','text');wire('opinion-context','context','advocate','context');
wire('task','text','advocate','input');out('advocate','critic');
wire('task','text','analyst','input');out('analyst','reviewer');
for(const [i,s] of ['advocate','critic','analyst','reviewer'].entries()) out(s,'comparison','items',i);
wire('comparison','text','auditor','input');wire('comparison','text','reports-context','text');
out('auditor','director');wire('reports-context','context','director','context');out('director','result','text');
for(const t of ['advocate','critic','analyst','reviewer','auditor','director']) model(t);
function group(id,title,color,members) {
  const ns=nodes.filter(n=>members.includes(n.id));
  const x=Math.min(...ns.map(n=>n.position.x))-36, y=Math.min(...ns.map(n=>n.position.y))-72;
  return {id,title,color,opacity:0.06,position:{x,y},size:{
    width:Math.max(...ns.map(n=>n.position.x+n.size.width))+36-x,
    height:Math.max(...ns.map(n=>n.position.y+n.size.height))+36-y
  },members};
}
const groups=[
  group('input-frame','Исходные данные','cyan',['task','interpretation','preference','model','opinion']),
  group('prompt-frame','Отдел промпт-инжиниринга','violet',['opinion-context','advocate','critic']),
  group('independent-frame','Независимая экспертиза','amber',['analyst','reviewer']),
  group('quality-frame','Отдел проверки на вшивость','red',['comparison','auditor']),
  group('director-frame','Начальник отдела','green',['reports-context','director','result'])
];
writeFileSync('examples/workflows/09-intellectual-department.json',JSON.stringify({formatVersion:1,name:'Intellectual Department',nodes,edges,groups,viewport:{x:0,y:0,zoom:1},bindings:[{alias:'demo-model',kind:'provider',label:'Shared local model'}]},null,2)+'\n');

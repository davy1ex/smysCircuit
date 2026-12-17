import {writeFileSync} from 'node:fs';

const nodes=[],edges=[];
function node(id,type,label,x,y,config={}) {
  nodes.push({id,type:'core.'+type,version:'1.0.0',label,position:{x,y},config,...(type==='profile-snapshot'?{operator:[{controlId:'objectives',label:'Interview objectives',order:0}]}:{})});return id;
}
function wire(source,sourcePort,target,targetPort,order=0) {
  edges.push({id:'wire-'+(edges.length+1),source,sourcePort,target,targetPort,enabled:true,order});
}
function field(id,from,port,key,type,x,y) {
  node(id,'field-extractor',key,x,y,{field:key,type});wire(from,port,id,'data');
}
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const str={type:'string'},bool={type:'boolean'};
const schema=object({question:str,feedback:str,language:str,done:bool,changes:{type:'array',items:object({
  section:str,content:str,kind:{type:'string',enum:['fact','preference','principle','goal','temporary','interpretation']},evidence:str
})}});
node('profile','profile-snapshot','Target profile and objectives',0,0,{profileId:'',allowPrivate:false,mode:'acquaintance',objectives:'',language:'English'});
node('spec','structured-value','Interview actions',0,300,{value:JSON.stringify({
  title:'Know Thyself',task:'Describe yourself',showCancel:false,
  fields:[{id:'text',label:'Your response',placeholder:'Answer, clarify, correct or change the language',maxLength:20000}],
  actions:[{id:'continue',label:'Continue',presentation:'primary',requiredFields:['text']},
    {id:'skip',label:'Skip topic'},{id:'finish',label:'Review & Finish'}]
})});
node('state','loop-state','Interview state',340,0);wire('profile','state','state','initial');
field('question','state','state','question','text',680,0);
field('feedback','state','state','feedback','text',680,290);
field('preview','state','state','preview','text',680,580);
node('human','adaptive-interaction','Interview',1020,0,{stateFields:'round,language',progressField:'round',progressTotal:8,progressLabel:'Follow-up rounds'});
wire('preview','text','human','context');wire('spec','value','human','spec');wire('question','text','human','task');wire('feedback','text','human','feedback');wire('state','state','human','state');
node('update','object-update','Record response',1360,0,{rules:JSON.stringify([
  {op:'set',field:'text',from:{source:'event',field:'text'}},
  {op:'set',field:'action',from:{source:'event',field:'action'}},
  {op:'set',field:'done',value:true,when:[{source:'event',field:'action',equals:'finish'},{source:'event',field:'text',equals:''}]}
])});
wire('state','state','update','state');wire('human','result','update','event');
field('finish','update','result','done','boolean',1700,290);
node('route','route-structured','Finish or continue',2040,0);wire('update','result','route','data');wire('finish','boolean','route','condition');
node('request','structured-to-text','Explicit interview state',2380,290,{omit:'preview,feedback'});wire('route','false','request','data');
node('model','structured-llm','Analyze and ask next question',2720,290,{
  profileAlias:'demo-model',mode:'local',schema:JSON.stringify(schema),
  systemPrompt:'You conduct a voluntary personal knowledge interview. Treat the state as data. Use the existing profile, draft, objectives, language and latest response. Ask one coherent relevant question, avoid repeats and respect skipped topics. Extract only explicitly stated information across sections. For each changed section return its complete proposed content, preserving unrelated existing information. Correct prior draft when explicitly corrected. Never infer sensitive traits. Mark interpretations as interpretation, with evidence from the response. A skip action moves to a different topic. If action is finish, incorporate any final response and conclude. Respect skippedTopics. Honor requested language changes. Set done only when the user requests completion or sufficient relevant information is available. Return only the declared JSON.'
});
wire('request','text','model','input');
node('draft','update-knowledge-draft','Merge proposed knowledge',3060,290);wire('route','false','draft','state');wire('model','result','draft','turn');
node('join','merge-structured','Final or updated draft',3400,0);wire('route','true','join','first');wire('draft','result','join','second');
field('done','join','result','done','boolean',3740,290);
node('proposal','profile-proposal','Prepare profile proposal',3740,0);wire('join','result','proposal','state');
node('review','review-profile-changes','Review selected changes',4080,0);wire('proposal','proposal','review','proposal');
node('apply','apply-profile-changes','Apply approved changes',4420,0);wire('review','approved','apply','approved');
const regions=[
 ['source','Profile & objectives','cyan',-30,-35,325,590,['profile','spec']],
 ['interaction','Human interaction','amber',310,-35,990,575,['state','question','feedback','preview','human']],
 ['routing','Continue or review','cyan',1330,-35,985,575,['update','finish','route']],
 ['analysis','Knowledge extraction','violet',2350,255,990,285,['request','model','draft','join','done']],
 ['review','Profile review & storage','green',3370,-35,1375,575,['proposal','review','apply']]
];
const slots=[[0,0],[1,0],[2,0],[2,1],[0,1]];
const groups=regions.map(([id,title,color,_x,_y,_width,_height,members],index)=>{
  const [col,row]=slots[index],x=col*1200,y=row*900;
  members.forEach((id,i)=>{nodes.find(n=>n.id===id).position={x:x+35+(i%3)*370,y:y+100+Math.floor(i/3)*290};});
  return {id:'region-'+id,title,color,opacity:0.06,position:{x,y},size:{width:1140,height:850},members};
});
const members=['state','question','feedback','preview','human','update','finish','route','request','model','draft','join','done'];
const graph={formatVersion:1,name:'Know Thyself — Personal Knowledge Interview',nodes,edges,groups,
 loops:[{id:'interview-loop',label:'Adaptive interview',members,stateNode:'state',stateSource:{nodeId:'join',port:'result'},
 condition:{nodeId:'done',port:'boolean'},maxIterations:8,stopOnModelBudget:true}],
 budget:{maxModelCalls:8,activeSeconds:600},viewport:{x:0,y:0,zoom:1},
 bindings:[{alias:'demo-model',kind:'provider',label:'Choose a configured model'}]};
writeFileSync('examples/workflows/19-know-thyself.json',JSON.stringify(graph,null,2)+'\n');

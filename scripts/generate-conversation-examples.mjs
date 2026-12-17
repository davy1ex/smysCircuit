import {writeFileSync} from 'node:fs';

function build(mode) {
  const people=mode==='chat'?[['assistant','Assistant']]:mode==='multi'?
    [['engineer','Engineer'],['critic','Critic'],['inventor','Inventor']]:
    [['proposer','Proposer'],['critic','Critic'],['reviewer','Reviewer']];
  const participants=[{id:'human',name:'Human',kind:'human'},...people.map(([id,name])=>({id,name,kind:'model'}))];
  const nodes=[],edges=[],members=[],groups=[];
  const node=(id,type,label,config={},x=0,y=0,loop=false)=>{
    nodes.push({id,type:'core.'+type,version:'1.0.0',label,position:{x,y},config});
    if(loop) members.push(id);
    return id;
  };
  const wire=(source,sourcePort,target,targetPort)=>edges.push({id:'wire-'+edges.length,source,sourcePort,target,targetPort,enabled:true,order:0});
  const initial={version:1,participants,events:[],ended:false};
  node('initial','structured-value','Initial conversation',{value:JSON.stringify(initial,null,2)},0,0);
  const humanDriven=mode==='chat'||mode==='multi';
  if(humanDriven) {
    const spec={presentation:'conversation',title:'Conversation',task:'Write a message and select its recipients.',
      fields:[{id:'text',label:'Message',required:false,maxLength:200000},
        {id:'recipients',label:'Recipients',required:false,maxLength:2000,options:people.map(([id,name])=>({id,label:name}))}],
      actions:[{id:'send',label:'Send',presentation:'primary',requiredFields:['text','recipients']},
        {id:'end',label:'End session',presentation:'secondary'}]};
    node('spec','structured-value','Message controls',{value:JSON.stringify(spec,null,2)},360,0);
    node('state','loop-state','Conversation state',{},720,0,true);
    wire('initial','value','state','initial');
    node('human','adaptive-interaction','Human message',{stateFields:'',progressField:'',progressTotal:10,progressLabel:'Turn'},1080,0,true);
    wire('spec','value','human','spec');wire('state','state','human','state');
    node('receive','conversation-append','Receive human message',{sender:'human',recipients:'',mode:'action'},1440,0,true);
    wire('state','state','receive','state');wire('human','result','receive','action');
  } else {
    node('topic','text','Discussion topic',{text:'Should a working software project be rewritten using a new architecture?'},360,0);
    node('human','human-interlock','Introduce topic',{mode:'response'},720,0);
    wire('topic','text','human','proposal');
    node('receive','conversation-append','Receive topic',{sender:'human',recipients:'proposer',mode:'message'},1080,0);
    wire('initial','value','receive','state');wire('human','approved','receive','message');
    node('state','loop-state','Discussion state',{},1440,0,true);
    wire('receive','state','state','initial');
    node('rounds','number','Maximum rounds',{value:3},1080,400);
  }
  let previous=humanDriven?['receive','state']:['state','state'];
  for(const [i,[id,name]] of people.entries()) {
    const x=i*760,y=humanDriven?560:1000;
    node('project-'+id,'conversation-project',name+' history',{participant:id,includeHistory:true},x,y,true);
    wire(...previous,'project-'+id,'state');
    node('model-'+id,'llm',name,{modelMode:'inline',profileAlias:'demo-model',systemMode:'inline',
      systemPrompt:({assistant:'Respond helpfully to the user.',engineer:'Analyze the engineering trade-offs, constraints and practical risks.',
        critic:'Examine assumptions and identify weaknesses. Explain your reasoning without predetermined conclusions.',
        inventor:'Explore creative alternatives and their trade-offs.',
        proposer:'Develop a clear proposal and respond to relevant feedback.',
        reviewer:'Review the discussion and identify a justified next step.'})[id]},x+380,y,true);
    wire('project-'+id,'input','model-'+id,'input');wire('project-'+id,'memory','model-'+id,'memory');
    const recipients=humanDriven?'human':({proposer:'critic,reviewer,human',critic:'reviewer,human',reviewer:'proposer,human'})[id];
    node('append-'+id,'conversation-append','Commit '+name,{sender:id,recipients,mode:'message'},x,y+400,true);
    wire('project-'+id,'active','append-'+id,'state');wire('model-'+id,'response','append-'+id,'message');
    node('merge-'+id,'merge-structured','Continue '+name,{},x+380,y+400,true);
    wire('project-'+id,'skip','merge-'+id,'first');wire('append-'+id,'state','merge-'+id,'second');
    previous=['merge-'+id,'result'];
  }
  node('viewer','conversation-viewer','Conversation Viewer',{layout:mode==='multi'?'participants':'timeline'},people.length*760,humanDriven?960:1400,true);
  nodes.find(n=>n.id==='viewer').operator=[{controlId:'conversation',label:'Conversation',order:0}];
  wire(...previous,'viewer','state');
  let condition;
  if(humanDriven) condition={nodeId:'receive',port:'ended'};
  else {
    node('limit','compare','Round limit reached',{operation:'greater-or-equal'},1440,400,true);
    wire('state','index','limit','left');wire('rounds','number','limit','right');
    condition={nodeId:'limit',port:'result'};
  }
  const maxIterations=mode==='multi'?6:humanDriven?10:3;
  const name=({chat:'Chat Reconstructed — Conventional AI Messenger',multi:'MultiChat — Independent Perspectives',
    conference:'Intellectual Conference — Programmable Group Discussion',autonomous:'The Useless Messenger — AI Talking to AI'})[mode];
  const sections=[['setup','INITIAL STATE',humanDriven?['initial','spec']:['initial','topic','human','receive','state','rounds','limit'],'amber'],
    ...(humanDriven?[['human-group','HUMAN INPUT',['state','human','receive'],'amber']]:[]),
    ...people.map(([id,name])=>['group-'+id,name.toUpperCase(),['project-'+id,'model-'+id,'append-'+id,'merge-'+id],'violet']),
    ['output','OUTPUT',['viewer'],'cyan']];
  for(const [id,title,ids,color] of sections) {
    if(!ids.length)continue;
    const ns=nodes.filter(n=>ids.includes(n.id));
    const minX=Math.min(...ns.map(n=>n.position.x))-30,minY=Math.min(...ns.map(n=>n.position.y))-60;
    const maxX=Math.max(...ns.map(n=>n.position.x))+340,maxY=Math.max(...ns.map(n=>n.position.y))+(id==='human-group'?460:400);
    groups.push({id,title,position:{x:minX,y:minY},size:{width:maxX-minX,height:maxY-minY},color,opacity:0.08,members:ids});
  }
  return {formatVersion:1,name,nodes,edges,groups,loops:[{id:'conversation-loop',label:'Bounded conversation',
    members,stateNode:'state',stateSource:{nodeId:'viewer',port:'state'},condition,maxIterations}],
    budget:{maxModelCalls:20,activeSeconds:300},viewport:{x:0,y:0,zoom:1},
    bindings:[{alias:'demo-model',kind:'provider',label:'Select a local provider'}]};
}
for(const [mode,file] of [['chat','21-chat-reconstructed'],['multi','22-multichat'],['conference','23-intellectual-conference'],['autonomous','24-useless-messenger']])
  writeFileSync('examples/workflows/'+file+'.json',JSON.stringify(build(mode),null,2)+'\n');

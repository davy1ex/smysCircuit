import {readFileSync,writeFileSync} from 'node:fs';
const lab=JSON.parse(readFileSync('examples/workflows/08-context-laboratory.json','utf8'));
const get=id=>structuredClone(lab.nodes.find(n=>n.id===id));
const node=(id,type,label,x,y,config={})=>({id,type,version:'1.0.0',label,position:{x,y},config});
const edge=(source,sourcePort,target,targetPort)=>({id:source+'-'+target+'-'+targetPort,source,sourcePort,target,targetPort,enabled:true,order:0});
const input=get('input');
input.position={x:0,y:0};
const system=get('system');
system.position={x:0,y:300};
const provider=get('provider');
provider.config.profileAlias='demo-model';
provider.position={x:0,y:600};
const memory=node('history','core.memory','Previous messages',0,900,{messages:[{role:'user',content:'We are planning a small umbrella rental pilot.'},{role:'assistant',content:'The pilot should be accessible.'}]});
const knowledge=node('knowledge','core.human-profile','Selected knowledge',360,1200,{profileId:'fictional-profile',sectionId:'occupation',allowPrivate:true});
const base=get('without');
const calls=['baseline','history-call','knowledge-call'].map((id,i)=>({...structuredClone(base),id,label:['Question only','With history','With Knowledge'][i],position:{x:760,y:i*350},operator:[{controlId:'response',label:'Response',order:0}]}));
const views=calls.map((c,i)=>node('view-'+i,'core.markdown','Result '+(i+1),1160,i*350));
const edges=[];
for(const [i,c] of calls.entries()) {
  edges.push(edge(input.id,'text',c.id,'input'),edge(system.id,'text',c.id,'system'),edge(provider.id,'model',c.id,'model'),edge(c.id,'response',views[i].id,'text'));
}
edges.push(edge('history','messages','history-call','memory'),edge('knowledge','context','knowledge-call','context'));
writeFileSync('examples/workflows/30-context-usage-laboratory.json',JSON.stringify({formatVersion:1,name:'Context Usage Laboratory',nodes:[input,system,provider,memory,knowledge,...calls,...views],edges,viewport:{x:0,y:0,zoom:1},bindings:lab.bindings},null,2)+'\n');

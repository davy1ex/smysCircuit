import {buildChatPayload,conversationStateSchema,defaultSampling,generationSchema,measureContextUsage,resolveGeneration,serializeConversationEvent} from '@circuits/contracts';
import type {ContextUsage,ConversationState,ExplicitMessage,Provider,SettingValue,Workflow} from '@circuits/contracts';

export function previewChatContext(graph:Workflow,state:ConversationState|undefined,draft:string,provider:Provider|undefined,privateState:boolean,settings:Record<string,SettingValue>):ContextUsage|undefined {
  const model=graph.nodes.find(n=>n.id==='model-assistant');
  if(!model) return undefined;
  if(!state) {
    try {
      const initial=graph.nodes.find(n=>n.id==='initial');
      const parsed=conversationStateSchema.safeParse(JSON.parse(String(initial?.config.value ?? '{}')));
      if(!parsed.success) return undefined;
      state=parsed.data;
    } catch {return undefined;}
  }
  try {
    const participant=state.participants.find(p=>p.id==='human');
    if(!participant) return undefined;
    const event={id:'draft',sequence:state.events.length+1,turn:1,sender:'human',recipients:['assistant'],content:draft,
      source:{artifactId:'draft',nodeId:'human'}};
    const memory:ExplicitMessage[]=graph.nodes.find(n=>n.id==='project-assistant')?.config.includeHistory===false ? [] :
      state.events.filter(e=>e.sender==='assistant' || e.recipients.includes('assistant')).map(e=>({
        role:e.sender==='assistant'?'assistant':'user',content:e.sender==='assistant'?e.content:serializeConversationEvent(state!,e)
      }));
    const generation=resolveGeneration({dialect:provider?.dialect ?? 'generic',reasoningModel:provider?.reasoningModel,
      legacyMax:provider?.runtimeLimits.maxOutputTokens,defaults:defaultSampling(settings),profile:provider?.generationDefaults,
      local:generationSchema.parse({sampling:model.config.sampling,options:model.config.options})});
    const payload=buildChatPayload({model:provider?.model ?? 'Unconfigured',stream:provider?.stream ?? false,
      system:String(model.config.systemPrompt ?? ''),input:serializeConversationEvent(state,event),memory,apiFields:generation.apiFields});
    return measureContextUsage(payload,{memory,windowTokens:provider?.runtimeLimits.contextWindowTokens,
      sources:{system:[{nodeId:model.id,port:'system'}],input:[{nodeId:'project-assistant',port:'input',private:privateState}],
        memory:[{nodeId:'project-assistant',port:'memory',private:privateState}]}});
  } catch {return undefined;}
}

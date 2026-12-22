import {buildChatPayload,conversationStateSchema,defaultSampling,generationSchema,makeContextDocument,measureContextUsage,resolveGeneration,serializeConversationEvent,knowledgeDocumentFields} from '@circuits/contracts';
import type {ChatKnowledgeSource,Context,ContextUsage,ConversationState,ExplicitMessage,HumanProfile,LocalTextFile,Provider,SettingValue,Workflow,KnowledgeReference} from '@circuits/contracts';

export async function chatDocuments(sources:ChatKnowledgeSource[],profiles:HumanProfile[],files:LocalTextFile[],artifacts:{id:string;revision:number;name:string;content:string;sensitivity:'normal'|'private'}[]=[]):Promise<Context> {
  return Promise.all(sources.map(async s=>{
    if(s.kind==='artifact') {
      const a=artifacts.find(a=>a.id===s.artifactId && a.revision===s.revision);
      if(!a) throw new Error('Selected Markdown version is unavailable.');
      return {...await makeContextDocument(knowledgeDocumentFields({kind:'artifact',resourceId:a.id,revision:a.revision,label:a.name,sensitivity:a.sensitivity},a.content)),
        provenance:{kind:'artifact' as const,resourceId:a.id,revision:a.revision}};
    }
    const profile=s.kind==='profile'?profiles.find(p=>p.id===s.profileId):undefined;
    const section=s.kind==='profile'?profile?.sections.find(p=>p.id===s.sectionId):undefined;
    const file=s.kind==='file'?files.find(f=>f.id===s.fileId):undefined;
    if(s.kind==='profile' && (!profile || !section) || s.kind==='file' && !file) throw new Error('Selected Knowledge source is unavailable.');
    const resource=s.kind==='profile'?profile!:file!;
    const sensitivity=section?.sensitivity ?? file!.sensitivity;
    if(sensitivity==='private' && !s.allowPrivate) throw new Error('Private source requires selection.');
    const label=section?profile!.name+' / '+section.name:file!.name;
    const reference:KnowledgeReference={kind:s.kind,resourceId:resource.id,revision:resource.revision,label,sensitivity,
      ...(s.kind==='profile'?{sectionId:s.sectionId}:{})};
    return {...await makeContextDocument(knowledgeDocumentFields(reference,section?.content ?? file!.content)),
      provenance:{kind:s.kind,resourceId:resource.id,revision:resource.revision,...(s.kind==='profile'?{sectionId:s.sectionId}:{})}};
  }));
}

export function previewChatContext(graph:Workflow,state:ConversationState|undefined,draft:string,provider:Provider|undefined,privateState:boolean,settings:Record<string,SettingValue>,excluded:string[],context:Context,partial?:string):{usage:ContextUsage;payload:Record<string,unknown>}|undefined {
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
      state.events.filter(e=>!excluded.includes(e.id) && (e.sender==='assistant' || e.recipients.includes('assistant'))).map(e=>({
        role:e.sender==='assistant'?'assistant':'user',content:e.sender==='assistant'?e.content:serializeConversationEvent(state!,e)
      }));
    if(partial) memory.push({role:'assistant',content:partial});
    const generation=resolveGeneration({dialect:provider?.dialect ?? 'generic',reasoningModel:provider?.reasoningModel,
      legacyMax:provider?.runtimeLimits.maxOutputTokens,defaults:defaultSampling(settings),profile:provider?.generationDefaults,
      local:generationSchema.parse({sampling:model.config.sampling,options:model.config.options})});
    const payload=buildChatPayload({model:provider?.model ?? 'Unconfigured',stream:provider?.stream ?? false,
      system:String(model.config.systemPrompt ?? ''),input:serializeConversationEvent(state,event),memory,context,apiFields:generation.apiFields});
    if(provider?.stream && (provider.dialect==='openai' || provider.streamUsage)) Object.assign(payload,{stream_options:{include_usage:true}});
    const usage=measureContextUsage(payload,{memory,context,windowTokens:provider?.runtimeLimits.contextWindowTokens,
      sources:{system:[{nodeId:model.id,port:'system'}],input:[{nodeId:'project-assistant',port:'input',private:privateState}],
        memory:[{nodeId:'project-assistant',port:'memory',private:privateState}],
        context:context.map((_,i)=>({nodeId:'chat-knowledge-'+i,port:'context'}))}});
    return usage ? {usage,payload} : undefined;
  } catch {return undefined;}
}

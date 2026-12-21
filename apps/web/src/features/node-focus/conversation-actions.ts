import type {ChatSearch,HumanAction,Interaction,ModelResearchControl,Run,RunScope,Workflow,WorkflowRecord} from '@circuits/contracts';
import type {ChatPreferences} from './chat-context-controls.tsx';
import {api} from '../../shared/api.ts';
import {isTerminalRun} from '../../shared/run-state.ts';

export type ConversationActions={
  sendConversation:(text:string,source?:string,retry?:boolean,context?:ChatPreferences,editId?:string,search?:ChatSearch,modelResearch?:ModelResearchControl)=>Promise<void>;
  selectChatProvider:(providerId?:string)=>Promise<void>;
};

type Dependencies={
  start:(scope:RunScope,propagate:boolean,releasedRunId?:string)=>Promise<Run|undefined>;
  recordStopped:(run:Run)=>void;
  finishPrevious:(run:Run)=>void;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;
  getGraph:()=>Workflow|undefined;
  editBindings:(edit:(old:Record<string,string>)=>Record<string,string>)=>void;
  flush:(retry:boolean)=>Promise<WorkflowRecord|undefined>;
};

const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,100));

// Conversation actions prepare a scope and submit the existing durable interaction.
// All planning, consent and execution remain in the shared Workbench start path.
export function createConversationActions({start,recordStopped,finishPrevious,respond,getGraph,editBindings,flush}:Dependencies):ConversationActions {
  return {
    async sendConversation(text,source,retry=false,context,editId,search,modelResearch) {
      if(source) {
        let previous=await api<Run>('/runs/'+source);
        if(!isTerminalRun(previous)) {
          previous=await api<Run>('/runs/'+source+'/cancel','POST',{});
          for(let i=0;!isTerminalRun(previous) && i<300;i++) {
            await pause();
            previous=await api<Run>('/runs/'+source);
          }
          if(!isTerminalRun(previous)) throw new Error('The previous chat turn is still stopping.');
          recordStopped(previous);
        }
        finishPrevious(previous);
      }
      const r=await start({mode:'workflow',usePins:false,chatTurn:true,...(source?{continueConversationFrom:source}:{}),
        ...(retry?{retryConversation:true as const}:{}),...(search?{chatSearch:search}:{}),...(modelResearch?{modelResearch}:{}),
        ...(editId?{editConversationEvent:editId}:{}),
        ...(context?{excludedConversationEvents:context.excluded}:{}),
        ...(context?.knowledge.length?{chatKnowledge:context.knowledge}:{}),
        ...(context?.partial?{includedPartialAttempt:context.partial}:{})},true,source);
      if(!r) throw new Error('Chat could not be started. Check the workflow and model settings.');
      for(let i=0;i<300;i++) {
        const current=await api<Run>('/runs/'+r.id);
        const interaction=current.attempts.find(a=>a.status==='waiting_for_human')?.interaction;
        if(current.status==='waiting_for_human' && interaction) {
          await respond(interaction,{action:'choose',id:'send',values:{text,recipients:JSON.stringify(['assistant'])}});
          return;
        }
        if(isTerminalRun(current)) throw new Error(current.error ?? 'Chat stopped before accepting the message.');
        await pause();
      }
      throw new Error('The chat is still starting. Open the active session to continue.');
    },
    async selectChatProvider(providerId) {
      const alias=String(getGraph()?.nodes.find(n=>n.id==='model-assistant')?.config.profileAlias ?? '');
      if(!alias) throw new Error('This chat has no model binding.');
      editBindings(old=>{const next={...old};if(providerId) next[alias]=providerId;else delete next[alias];return next;});
      if(!await flush(true)) throw new Error('Model selection could not be saved. Check the workflow save status.');
    }
  };
}

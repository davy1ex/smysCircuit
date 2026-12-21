import {contextSchema,searchResultSchema,conversationStateSchema} from '@circuits/contracts';
import {withoutModelResearch,isModelResearchChat,isConventionalChat,baseChatSnapshot,withChatKnowledge,chatResearchBranch} from '@circuits/contracts/conversation-graph';
import type {WorkflowRecord,RunScope,ConversationState} from '@circuits/contracts';
import type {RunRepository} from '../domain/repository.ts';
import {SafeError} from '../../../shared/errors.ts';

export function prepareConversationContinuation(workflow:WorkflowRecord,scope:RunScope,repo:RunRepository):WorkflowRecord {
    if((scope.chatSearch || scope.modelResearch || scope.excludedConversationEvents || scope.includedPartialAttempt || scope.chatKnowledge || scope.editConversationEvent) && !scope.chatTurn)
      throw new SafeError('SCOPE','Chat context controls require a chat turn',422);
    if(scope.chatTurn && (scope.mode!=='workflow' || scope.nodeId || scope.runId || scope.usePins!==false || !isConventionalChat(workflow.definition)))
      throw new SafeError('SCOPE','Chat turns require the conventional chat and no pins',422);
    if(scope.includedPartialAttempt && !scope.continueConversationFrom)
      throw new SafeError('SCOPE','A stopped chat is required to include a partial response',422);
    if(scope.editConversationEvent && ((!scope.continueConversationFrom && !scope.chatTurn) || scope.retryConversation || scope.includedPartialAttempt))
      throw new SafeError('SCOPE','Editing requires a previous chat without retry or partial inclusion',422);
    if(scope.continueConversationFrom || scope.retryConversation) {
      if(scope.mode!=='workflow' || scope.nodeId || scope.runId || !scope.continueConversationFrom ||
        scope.usePins!==false || !isConventionalChat(workflow.definition))
        throw new SafeError('SCOPE','Conversation continuation requires the conventional chat and no pins',422);
      const source=repo.get(scope.continueConversationFrom);
      const snapshot=repo.snapshot(source.id) as {workflow:WorkflowRecord};
      const reconstructed=baseChatSnapshot(snapshot.workflow.definition,source.scope?.chatKnowledge,source.scope?.chatSearch);
      const base=source.scope?.modelResearch?.mode==='off' && isModelResearchChat(workflow.definition) ? workflow.definition : reconstructed;
      if((scope.conversationId ? !repo.belongsToConversation(source.id,scope.conversationId) : source.workflowId!==workflow.id) || ['queued','running','waiting_for_human'].includes(source.status) ||
        !base || !isConventionalChat(base))
        throw new SafeError('SCOPE','Select a completed session of this chat',422);
      const values=source.attempts.filter(a=>a.status==='succeeded' && ['receive','append-assistant','viewer'].includes(a.nodeId))
        .flatMap(a=>Object.values(a.outputs ?? {}));
      const privateState=snapshot.workflow.definition.nodes.find(n=>n.id==='initial')?.config.sensitivity==='private' || values.some(v=>v.metadata?.sensitivity==='private' && conversationStateSchema.safeParse(v.value).success);
      const states=values
        .map(v=>conversationStateSchema.safeParse(v.value)).filter(v=>v.success).map(v=>v.data);
      let state=states.reduce<ConversationState|undefined>((best,s)=>
        !best || s.events.length>=best.events.length ? s : best,undefined);
      if(!state && scope.chatTurn && ['cancelled','failed','interrupted'].includes(source.status)) {
        try {
          const initial=base.nodes.find(n=>n.id==='initial');
          const parsed=conversationStateSchema.safeParse(JSON.parse(String(initial?.config.value ?? '{}')));
          if(parsed.success) state=parsed.data;
        } catch {/* An invalid initial state cannot be continued. */}
      }
      if(!state || !state.participants.some(p=>p.id==='human' && p.kind==='human') ||
        !state.participants.some(p=>p.id==='assistant' && p.kind==='model'))
        throw new SafeError('INPUT','No committed chat history is available',422);
      if(scope.editConversationEvent) {
        const index=state.events.findIndex(e=>e.id===scope.editConversationEvent && e.sender==='human');
        if(index<0) throw new SafeError('INPUT','Select a human message from this chat',422);
        // The prior run remains immutable. The new turn starts at the selected message.
        state.events=state.events.slice(0,index);
      }
      let retriedId:string|undefined;
      if(scope.retryConversation) {
        if(!['failed','cancelled','interrupted'].includes(source.status) || state.events.at(-1)?.sender!=='human')
          throw new SafeError('INPUT','Only an unanswered message can be retried',422);
        retriedId=state.events.pop()?.id;
      }
      if(scope.chatTurn) {
        const partial=source.attempts.findLast(a=>['model-assistant','research-next','research-final'].includes(a.nodeId) && !!a.partial && !!a.id);
        const canKeepPartial=!scope.retryConversation && !scope.editConversationEvent && ['cancelled','interrupted'].includes(source.status) &&
          !!partial?.id && state.events.at(-1)?.sender==='human' && state.events.length<1000;
        if(scope.includedPartialAttempt && (!canKeepPartial || partial?.id!==scope.includedPartialAttempt))
          throw new SafeError('INPUT','No stopped partial response is available',422);
        if(canKeepPartial && partial?.id && partial.partial) {
          const id='partial-'+partial.id;
          state.events.push({id,sequence:state.events.length+1,turn:state.events.at(-1)!.turn,sender:'assistant',recipients:['human'],
            content:partial.partial,source:{artifactId:id,nodeId:partial.nodeId,invocationId:partial.id},
            ...(scope.includedPartialAttempt===partial.id?{}:{contextExcluded:true as const})});
        }
        const excluded=new Set((scope.excludedConversationEvents ?? state.events.filter(e=>e.contextExcluded).map(e=>e.id)).filter(id=>id!==retriedId));
        if(canKeepPartial && partial?.id && scope.includedPartialAttempt!==partial.id) excluded.add('partial-'+partial.id);
        if([...excluded].some(id=>!id.startsWith('return-') && !state.events.some(e=>e.id===id))) throw new SafeError('INPUT','Unknown conversation message',422);
        for(const event of state.events) {
          if(excluded.has(event.id)) event.contextExcluded=true;
          else delete event.contextExcluded;
        }
      }
      state.ended=false;
      workflow=structuredClone(workflow);
      workflow.definition.nodes.find(n=>n.id==='initial')!.config={value:JSON.stringify(state),...(privateState?{sensitivity:'private'}:{})};
      // Research evidence is carried only from the selected preceding turn.
      // Edits, retries and excluded messages start with no implicit research history.
      if(isModelResearchChat(workflow.definition)) {
        const history=workflow.definition.nodes.find(n=>n.id==='research-history')!;
        if(!scope.editConversationEvent && !scope.retryConversation && !scope.excludedConversationEvents?.length) {
          const prior=snapshot.workflow.definition.nodes.find(n=>n.id==='research-history')?.config;
          const previousDocs=contextSchema.safeParse(prior?.documents ?? []);
          const previousSearches=Array.isArray(prior?.results)?prior.results.filter(r=>searchResultSchema.safeParse(r).success):[];
          const documents=previousDocs.success?[...previousDocs.data]:[];
          const results:unknown[]=[...previousSearches];
          const priorIndex=typeof prior?.activeIndex==='number'?prior.activeIndex:results.length-1;
          let activeIndex=priorIndex;
          let lastSearchIndex=-1;
          let lastUsefulIndex=-1;
          for(const a of source.attempts) {
            if(a.status!=='succeeded' || !a.id) continue;
            if(['research-search-1','research-search-2'].includes(a.nodeId)) {
              const value=searchResultSchema.safeParse(a.outputs?.results?.value);
              if(value.success) {
                results.push(value.data);
                lastSearchIndex=results.length-1;
                if(value.data.hits.length) lastUsefulIndex=lastSearchIndex;
              }
            }
            if(['research-snippets-1','research-snippets-2','research-read-history','research-read-1'].includes(a.nodeId)) {
              const value=contextSchema.safeParse(a.outputs?.context?.value);
              if(value.success) for(const [i,d] of value.data.entries())
                documents.push({...d,sourceId:('history:'+source.id+':'+a.id+':'+i).slice(0,256)});
            }
          }
          let size=0;
          const retained=documents.reverse().filter(d=>{if(size+d.text.length>48000) return false;size+=d.text.length;return true;}).slice(0,40).reverse();
          if(lastSearchIndex>=0) activeIndex=lastUsefulIndex>=0?lastUsefulIndex:lastSearchIndex;
          const removed=Math.max(0,results.length-5);
          history.config={documents:retained,results:results.slice(removed),...(activeIndex>=removed?{activeIndex:activeIndex-removed}:{})};
        } else history.config={documents:[],results:[]};
      }

    }
  if(scope.modelResearch) {
    if(!scope.chatTurn || !isModelResearchChat(workflow.definition))
      throw new SafeError('SCOPE','Model research controls require a model research chat',422);
    workflow=structuredClone(workflow);
    if(scope.modelResearch.mode==='off') workflow.definition=withoutModelResearch(workflow.definition);
    else workflow.definition.nodes.find(n=>n.id==='model-assistant')!.config.manualQuery=scope.modelResearch.query;
  }
  if(scope.chatTurn) {
    const branch=chatResearchBranch(workflow.definition);
    if(scope.chatSearch && !branch) throw new SafeError('SCOPE','This graph has no connected chat research branch',422);
    if(branch) {
      // Only configuration changes in the execution snapshot. All nodes and wires
      // already belong to the saved graph.
      workflow=structuredClone(workflow);
      const enabled=workflow.definition.nodes.find(n=>n.id===branch.enabled.id)!;
      const search=workflow.definition.nodes.find(n=>n.id===branch.search.id)!;
      const inspect=workflow.definition.nodes.find(n=>n.id===branch.inspect.id)!;
      enabled.config.value=!!scope.chatSearch;
      if(scope.chatSearch) {
        const options=scope.chatSearch;
        search.config={...search.config,provider:options.provider ?? 'default',
          domain:options.domain ?? '',after:options.after ?? '',before:options.before ?? '',limit:options.limit};
        inspect.config={...inspect.config,maxPages:options.maxPages};
      }
    }
  }
  if(scope.chatTurn && scope.chatKnowledge?.length)
    workflow={...workflow,definition:withChatKnowledge(workflow.definition,scope.chatKnowledge)};
  return workflow;
}

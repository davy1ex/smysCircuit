import {isConventionalChat,conversationStateSchema} from '@circuits/contracts';
import type {WorkflowRecord,RunScope,ConversationState} from '@circuits/contracts';
import type {RunRepository} from '../domain/repository.ts';
import {SafeError} from '../../../shared/errors.ts';

export function prepareConversationContinuation(workflow:WorkflowRecord,scope:RunScope,repo:RunRepository):WorkflowRecord {
    if(scope.continueConversationFrom || scope.retryConversation) {
      if(scope.mode!=='workflow' || scope.nodeId || scope.runId || !scope.continueConversationFrom ||
        scope.usePins!==false || !isConventionalChat(workflow.definition))
        throw new SafeError('SCOPE','Conversation continuation requires the conventional chat and no pins',422);
      const source=repo.get(scope.continueConversationFrom);
      const snapshot=repo.snapshot(source.id) as {workflow:WorkflowRecord};
      if(source.workflowId!==workflow.id || ['queued','running','waiting_for_human'].includes(source.status) ||
        !isConventionalChat(snapshot.workflow.definition))
        throw new SafeError('SCOPE','Select a completed session of this chat',422);
      const states=source.attempts.filter(a=>a.status==='succeeded' && ['receive','append-assistant','viewer'].includes(a.nodeId))
        .flatMap(a=>Object.values(a.outputs ?? {})).filter(v=>v.metadata?.sensitivity!=='private')
        .map(v=>conversationStateSchema.safeParse(v.value)).filter(v=>v.success).map(v=>v.data);
      const state=states.reduce<ConversationState|undefined>((best,s)=>
        !best || s.events.length>=best.events.length ? s : best,undefined);
      if(!state || !state.participants.some(p=>p.id==='human' && p.kind==='human') ||
        !state.participants.some(p=>p.id==='assistant' && p.kind==='model'))
        throw new SafeError('INPUT','No committed chat history is available',422);
      if(scope.retryConversation) {
        if(!['failed','cancelled','interrupted'].includes(source.status) || state.events.at(-1)?.sender!=='human')
          throw new SafeError('INPUT','Only an unanswered message can be retried',422);
        state.events.pop();
      }
      state.ended=false;
      workflow=structuredClone(workflow);
      workflow.definition.nodes.find(n=>n.id==='initial')!.config={value:JSON.stringify(state)};
    }
  return workflow;
}

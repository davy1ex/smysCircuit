import type {Provider,RunScope,WorkflowRecord} from '@circuits/contracts';
import type {RunRepository} from '../domain/repository.ts';
import {issueRunPolicy} from './run-policy.ts';
import {SafeError} from '../../../shared/errors.ts';
import {prepareConversationContinuation} from './conversation-continuation.ts';

export function requiresConversationPreparation(scope:RunScope):boolean {
  return !!(scope.chatTurn || scope.chatSearch || scope.modelResearch || scope.excludedConversationEvents ||
    scope.includedPartialAttempt || scope.chatKnowledge || scope.editConversationEvent || scope.continueConversationFrom || scope.retryConversation);
}

export interface ConversationPreparation {
  prepare(workflow:WorkflowRecord,scope:RunScope):WorkflowRecord;
  policy(workflow:WorkflowRecord,scope:RunScope,runId?:string):ReturnType<typeof issueRunPolicy>;
  provider?(scope:RunScope,alias:string,allowDefault:boolean):Provider|undefined;
}

// The conversation service owns local selections. The executor owns validation,
// planning and authorization of the resulting snapshot.
export class ServerConversationPreparation implements ConversationPreparation {
  constructor(
    private readonly repo:RunRepository,
    private readonly prepareWorkspace:(workflow:WorkflowRecord,scope:RunScope)=>WorkflowRecord,
    private readonly identity:(workflow:WorkflowRecord,id:string,recovering:boolean)=>string,
    private readonly resolveProvider?:(conversationId:string,alias:string,allowDefault:boolean)=>Provider,
  ) {}
  provider(scope:RunScope,alias:string,allowDefault:boolean) {
    return scope.conversationId ? this.resolveProvider?.(scope.conversationId,alias,allowDefault) : undefined;
  }
  policy(workflow:WorkflowRecord,scope:RunScope,runId?:string) {
    if(!scope.chatTurn) return issueRunPolicy(workflow.definition,{kind:'exclusive'});
    if(!scope.conversationId && runId) return issueRunPolicy(workflow.definition,{kind:'exclusive'},Object.fromEntries((workflow.definition.loops ?? []).map(l=>[l.id,{iterations:1,reason:'chat_turn' as const}])));
    if(!scope.conversationId) throw new SafeError('SCOPE','Verified conversation identity required',422);
    const id=this.identity(workflow,scope.conversationId,!!runId);
    if(runId && !this.repo.belongsToConversation(runId,id)) throw new SafeError('RECOVERY','Conversation run identity is invalid',500);
    return issueRunPolicy(workflow.definition,{kind:'keyed',key:'conversation:'+id},Object.fromEntries((workflow.definition.loops ?? []).map(l=>[l.id,{iterations:1,reason:'chat_turn' as const}])),{conversationId:id});
  }
  prepare(workflow:WorkflowRecord,scope:RunScope):WorkflowRecord {
    return this.prepareWorkspace(prepareConversationContinuation(workflow,scope,this.repo),scope);
  }
}

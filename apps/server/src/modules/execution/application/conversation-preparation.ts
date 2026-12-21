import type {Provider,RunScope,WorkflowRecord} from '@circuits/contracts';
import type {RunRepository} from '../domain/repository.ts';
import {prepareConversationContinuation} from './conversation-continuation.ts';

export interface ConversationPreparation {
  prepare(workflow:WorkflowRecord,scope:RunScope):WorkflowRecord;
  provider?(conversationId:string,alias:string,allowDefault:boolean):Provider;
}

// The conversation service owns local selections. The executor owns validation,
// planning and authorization of the resulting snapshot.
export class ServerConversationPreparation implements ConversationPreparation {
  constructor(
    private readonly repo:RunRepository,
    private readonly prepareWorkspace:(workflow:WorkflowRecord,scope:RunScope)=>WorkflowRecord,
    readonly provider?:(conversationId:string,alias:string,allowDefault:boolean)=>Provider,
  ) {}
  prepare(workflow:WorkflowRecord,scope:RunScope):WorkflowRecord {
    return this.prepareWorkspace(prepareConversationContinuation(workflow,scope,this.repo),scope);
  }
}

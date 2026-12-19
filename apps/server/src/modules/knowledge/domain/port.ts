import type {Context,KnowledgeReference,ProfileProposal} from '@circuits/contracts';

export type ResolvedKnowledge={reference:KnowledgeReference;context:Context};
export interface KnowledgeResolver {
  rebase(proposal:ProfileProposal):ProfileProposal;
  apply(proposal:ProfileProposal,approval:{interactionId:string;runId:string}):unknown;
  resolve(kind:'profile'|'file'|'profile-snapshot'|'artifact',config:Record<string,unknown>):ResolvedKnowledge;
}

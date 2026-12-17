import type {Context,KnowledgeReference} from '@circuits/contracts';

export type ResolvedKnowledge={reference:KnowledgeReference;context:Context};
export interface KnowledgeResolver {
  resolve(kind:'profile'|'file',config:Record<string,unknown>):ResolvedKnowledge;
}

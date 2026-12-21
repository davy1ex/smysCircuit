// Browser-safe Conversation graph operations. The general contracts entry retains these exports.
import type {Workflow} from './index.ts';
import {isPlainChat,chatResearchBranch} from './chat-topology.ts';
import {isModelResearchChat} from './chat-model-graph.ts';

export function isConventionalChat(graph:Workflow):boolean {
  return isPlainChat(graph) || !!chatResearchBranch(graph) || isModelResearchChat(graph);
}

export {chatResearchBranch} from './chat-topology.ts';
export {withChatKnowledge} from './chat-knowledge-graph.ts';
export {baseChatSnapshot} from './chat-snapshots.ts';
export {withChatSearch,withoutChatSearch} from './chat-search-graph.ts';
export {withModelResearch,isModelResearchChat,withoutModelResearch} from './chat-model-graph.ts';
export {upgradeChatResearch,canUpgradeChatResearch} from './chat-research-upgrade.ts';

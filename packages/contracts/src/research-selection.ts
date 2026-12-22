import type {Workflow} from './index.ts';
import type {ChatSearch} from './research.ts';
import {chatResearchBranch} from './chat-topology.ts';

// Configure only the registered branch in a turn snapshot. Recognition also
// checks the wires, so unrelated search nodes remain untouched.
export function selectChatResearch(graph:Workflow,options?:ChatSearch):Workflow {
  const branch=chatResearchBranch(graph);
  if(!branch) throw new Error('This graph has no connected chat research branch');
  const result=structuredClone(graph);
  const enabled=result.nodes.find(n=>n.id===branch.enabled.id)!;
  const search=result.nodes.find(n=>n.id===branch.search.id)!;
  const inspect=result.nodes.find(n=>n.id===branch.inspect.id)!;
  enabled.config.value=!!options;
  if(options) {
    search.config={...search.config,provider:options.provider ?? 'default',
      domain:options.domain ?? '',after:options.after ?? '',before:options.before ?? '',limit:options.limit};
    inspect.config={...inspect.config,maxPages:options.maxPages};
  }
  return result;
}

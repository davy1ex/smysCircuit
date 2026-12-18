import {previewContextUsage} from '@circuits/contracts';
import type {Workflow,CircuitNode,Provider} from '@circuits/contracts';

export function ContextPreview({graph,node,providers,bindings}:{graph:Workflow;node:CircuitNode;providers:Provider[];bindings:Record<string,string>}) {
  const preview=previewContextUsage(graph,node);
  if(!preview) return null;
  const wire=graph.edges.find(e=>e.enabled && e.target===node.id && e.targetPort==='model');
  const source=wire ? graph.nodes.find(n=>n.id===wire.source && n.type==='core.provider' && wire.sourcePort==='model') : undefined;
  const alias=wire ? source?.config.profileAlias : node.config.profileAlias;
  const provider=typeof alias==='string' ? providers.find(p=>p.id===bindings[alias]) : undefined;
  const window=provider?.runtimeLimits.contextWindowTokens;
  return <p className="context-preview">Current draft context · ~{preview.estimatedTokens.toLocaleString()} input tokens
    <small> · Configured window {window===undefined?'Unknown':window.toLocaleString()+' tokens'}</small>
    {preview.incomplete && <small> · incomplete, connected values resolve during execution</small>}
  </p>;
}

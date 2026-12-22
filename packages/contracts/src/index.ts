import {chatSearchSchema} from './research.ts';
import {researchQuerySchema} from './model-research.ts';
import { z } from 'zod';
import {modelPriceSchema} from './metrics.ts';
export * from './metrics.ts';
export * from './context-usage.ts';
import {dialectSchema,generationSchema} from './inference.ts';
import {profileReviewActionSchema,profileRefreshActionSchema,chatKnowledgeSourceSchema} from './knowledge.ts';
import {choiceActionSchema} from './adaptive.ts';
export * from './adaptive.ts';
export * from './research.ts';
export * from './research-selection.ts';
export * from './research-presentation.ts';
export * from './data.ts';
export * from './knowledge.ts';
export * from './knowledge-selection.ts';
export * from './structured.ts';
export * from './conventional-chat.ts';
export * from './execution-data.ts';

export const valueType = z.enum(['text', 'json', 'task', 'context', 'messages', 'model-ref', 'core.structured-json@1.0.0', 'core.number@1.0.0', 'core.boolean@1.0.0', 'core.sampling-config@1.0.0', 'core.inference-options@1.0.0']);
export type ValueType = z.infer<typeof valueType>;
const id = z.string().min(1).max(200);
export const positionSchema = z.object({ x: z.number().finite(), y: z.number().finite() }).strict();
export const operatorExposureSchema = z.object({
  controlId:id, label:id, order:z.number().int().min(0).max(9999), collapsed:z.boolean().optional()
}).strict();
export const nodeSchema = z.object({
  id, type: id, version: z.string().regex(/^\d+\.\d+\.\d+$/), label: id,
  position: positionSchema, size: z.object({width:z.number().min(230).max(1000),height:z.number().min(150).max(1000)}).strict().optional(), config: z.record(z.string(), z.unknown()),
  operator:z.array(operatorExposureSchema).max(20).optional(), exposedInputs:z.array(id).max(20).optional()
}).strict();
export const edgeSchema = z.object({
  id, source: id, sourcePort: id, target: id, targetPort: id,
  enabled: z.boolean(), order: z.number().int().min(0)
}).strict();
export const groupColorSchema = z.enum(['cyan','violet','amber','red','green']);
export const groupSchema = z.object({
  id, title:id, description:z.string().max(2000).optional(), position:positionSchema,
  size:z.object({width:z.number().finite().min(160).max(20000),height:z.number().finite().min(100).max(20000)}).strict(),
  color:groupColorSchema, opacity:z.number().finite().min(0.02).max(0.25), members:z.array(id).max(100)
}).strict();
export type GroupFrame = z.infer<typeof groupSchema>;
const outputRefSchema=z.object({nodeId:id,port:id}).strict();
export const loopSchema=z.object({
  id,label:id,members:z.array(id).min(2).max(100),stateNode:id,
  stateSource:outputRefSchema,condition:outputRefSchema,maxIterations:z.number().int().min(1).max(10),stopOnModelBudget:z.literal(true).optional()
}).strict();
export type LoopScope=z.infer<typeof loopSchema>;
export const budgetSchema=z.object({
  maxModelCalls:z.number().int().min(1).max(20),activeSeconds:z.number().int().min(1).max(3600)
}).strict();
export const DEFAULT_BUDGET={maxModelCalls:20,activeSeconds:300};
const guidanceText=z.string().trim().min(1).max(1000);
export const workflowDescriptionSchema=z.object({
  version:z.literal(1),title:id,summary:guidanceText,useCase:guidanceText,
  resources:z.array(guidanceText).max(20),steps:z.array(guidanceText).max(20),
  outputs:z.array(guidanceText).max(20),
  regions:z.array(z.object({label:id,description:guidanceText,target:z.discriminatedUnion('kind',[
    z.object({kind:z.literal('node'),id}).strict(),z.object({kind:z.literal('group'),id}).strict()
  ])}).strict()).max(100),
  experiments:z.array(guidanceText).max(20),limitations:z.array(guidanceText).max(20)
}).strict();
export type WorkflowDescription=z.infer<typeof workflowDescriptionSchema>;
export const workflowSchema = z.object({
  formatVersion: z.literal(1), name: id, nodes: z.array(nodeSchema).max(100),
  description:workflowDescriptionSchema.optional(),
  edges: z.array(edgeSchema).max(250), groups:z.array(groupSchema).max(100).optional(),
  loops:z.array(loopSchema).max(20).optional(),budget:budgetSchema.optional(),
  viewport: positionSchema.extend({ zoom: z.number().min(0.1).max(3) }),
  bindings: z.array(z.object({ alias: id, kind: z.enum(['provider','profile','file','folder','prompt']), label: id }).strict()).max(100)
}).strict();
export type Workflow = z.infer<typeof workflowSchema>;
export type CircuitNode = z.infer<typeof nodeSchema>;
export type CircuitEdge = z.infer<typeof edgeSchema>;
export type WorkflowRecord = { id: string; revision: number; definition: Workflow };
export type Port = { id: string; type: string; required?: boolean; multiple?: boolean; description?:string; fallback?:string };
export type ComponentDocumentation = {
  tags:string[]; examples:string[]; author:string; documentation?:string;
  sideEffects:string[]; limitations:string[];
};
export type ComponentAccent = 'cyan'|'violet'|'amber'|'neutral'|'green';
export type Field = { help?:string; optionHelp?:Record<string,string>; optionPreview?:Record<string,'stack'|'columns'>; key: string; label: string; kind: 'text' | 'provider' | 'mode' | 'json' | 'documents' | 'sensitivity' | 'number' | 'boolean' | 'sampling' | 'inference' | 'profile-source' | 'file-source' | 'profile-target'; min?:number; max?:number; step?:number; slider?:boolean; multiline?: boolean; overriddenBy?: string; options?:string[]; maxLength?:number };
export type OperatorControl =
  | {id:string;kind:'input';field:string;editor?:'text'|'documents'|'messages'|'number'|'boolean'|'sampling'|'inference';defaultExposure?:boolean}
  | {id:string;kind:'result';port:string;direction:'input'|'output';defaultExposure?:boolean}
  | {id:string;kind:'conversation';port:string;defaultExposure?:boolean}
  | {id:string;kind:'human'|'status'};
export { explicitMessagesSchema as messagesSchema } from './data.ts';
import { explicitMessagesSchema as messagesSchema } from './data.ts';
export type ExplicitMessage = z.infer<typeof messagesSchema>[number];
export type ComponentPreset = {id:string;name:string;type:string;version:string;config:Record<string,unknown>;revision:number};
export type PromptPreset = { id:string; name:string; content:string; revision:number; builtin:boolean };
export const scopeSchema = z.object({
  mode:z.enum(['workflow','node','upstream','replay']), nodeId:id.optional(),
  runId:id.optional(), usePins:z.boolean().optional(), continueConversationFrom:id.optional(), retryConversation:z.literal(true).optional(),
  conversationId:id.optional(), chatTurn:z.literal(true).optional(), excludedConversationEvents:z.array(id).max(1000).optional(),
  includedPartialAttempt:id.optional(),editConversationEvent:id.optional(),chatKnowledge:z.array(chatKnowledgeSourceSchema).max(10).optional(),chatSearch:chatSearchSchema.optional(),modelResearch:z.discriminatedUnion('mode',[z.object({mode:z.literal('off')}).strict(),z.object({mode:z.literal('manual'),query:researchQuerySchema}).strict()]).optional()
}).strict();
export type RunScope = z.infer<typeof scopeSchema>;
export type ParameterPort = {id:string;field:string;key:string;type:string;description?:string;fallback?:string};
export type Manifest = {
  typeId: string; version: string; label: string; category: string; description: string;
  inputs: Port[]; outputs: Port[]; defaults: Record<string, unknown>; fields: Field[];
  resourceSource?:'profile'|'file'|'profile-snapshot'|'artifact'; profileApproval?:true; profileWrite?:true; loopState?:true; inputPolicy?:'one-active'; renderer?: 'markdown'|'conversation'; promptField?:string; orderedInputs?:boolean; capabilities: ('llm'|'web-search'|'web-read')[]; behavior: 'pure' | 'inference' | 'sink' | 'human' | 'network'; configSchema: Record<string, unknown>;
  operator?:OperatorControl[]; parameterPorts?:ParameterPort[];
  presetFields?:string[];
  documentation?:ComponentDocumentation; presentation?:{accent?:ComponentAccent;
    fields?:Record<string,{level:'essential'|'advanced';group?:string;order?:number;hint?:string;required?:boolean;when?:{field:string;equals:string|number|boolean}}>};
};
export const runtimeLimitsSchema = z.object({
  requestDeadlineSeconds:z.number().int().min(1).max(3600).default(60),
  streamInactivitySeconds:z.number().int().min(1).max(3600).default(60),
  maxOutputTokens:z.number().int().min(1).max(131072).optional(),
  contextWindowTokens:z.number().int().min(1).max(2147483647).optional()
}).strict();
export type RuntimeLimits = z.infer<typeof runtimeLimitsSchema>;
export type RequestRuntimeEvidence = {
  requestDeadlineMs:number; streamInactivityMs:number|null;
  maxResponseBytes:number; maxFrameBytes:number|null; maxOutputBytes:number;
};
export type Provider = { id: string; alias: string; endpoint: string; model: string; hasKey: boolean; revision: number; stream: boolean; trusted: boolean; runtimeLimits:RuntimeLimits; dialect?:import('./inference.ts').Dialect; reasoningModel?:boolean; streamUsage?:boolean; generationDefaults?:import('./inference.ts').Generation; managed?: boolean; isDefault?: boolean; price?:import('./metrics.ts').ModelPrice };
export const providerInputSchema = z.object({
  alias: z.string().min(1).max(80).regex(/^[\p{L}\p{N} _.-]+$/u), endpoint: z.string().url().max(2048),
  model: z.string().min(1).max(200), stream: z.boolean(),
  price:modelPriceSchema.nullable().optional(), runtimeLimits:runtimeLimitsSchema.optional(), dialect:dialectSchema.optional(), reasoningModel:z.boolean().optional(), streamUsage:z.boolean().optional(), generationDefaults:generationSchema.optional(), key: z.string().min(1).max(4096).optional(), removeKey: z.boolean().optional(), trustEndpoint: z.boolean().optional()
}).strict().refine(v => !(v.key && v.removeKey), 'Choose replacement or removal');
export type ProviderInput = z.infer<typeof providerInputSchema>;
export type ArtifactValue = { type: string; value: unknown; id?: string; source?: { nodeId: string; port: string; runId: string; attemptId?:string; loopId?:string; iteration?:number }; metadata?: { sensitivity:'normal'|'private'; derivedFrom:string[]; projection?:{visible:number} } };
export const humanModeSchema = z.enum(['approval','review','response']);
export type HumanMode = z.infer<typeof humanModeSchema>;
export const humanActionSchema = z.discriminatedUnion('action', [
  choiceActionSchema,
  profileReviewActionSchema,
  profileRefreshActionSchema,
  z.object({action:z.literal('approve')}).strict(),
  z.object({action:z.literal('edit'),value:z.string().min(1).max(200000)}).strict(),
  z.object({action:z.literal('submit'),value:z.string().min(1).max(200000)}).strict(),
  z.object({action:z.literal('reject')}).strict(),
  z.object({action:z.literal('cancel')}).strict()
]);
export type HumanAction = z.infer<typeof humanActionSchema>;
export type HumanRequest = {kind:'human'; mode:HumanMode; value:ArtifactValue; specification?:import('./adaptive.ts').InteractionSpec; profileReview?:import('./knowledge.ts').ProfileProposal};
export type Interaction = {id:string; workflowId:string; runId:string; nodeId:string; attemptId?:string; loopId?:string; iteration?:number; request:HumanRequest; action?:HumanAction; at:string; actedAt?:string};
export type RunStatus = 'queued' | 'running' | 'waiting_for_human' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted' | 'limited';
export type NodeStatus = RunStatus | 'skipped' | 'inactive';
export type RunEvent = { seq: number; at: string; type: string; nodeId?: string; data: Record<string, unknown> };
export type FailureDiagnostic = {
  code:string; stage?:'connecting'|'reading'|'streaming'; timeoutMs?:number; elapsedMs?:number; phase?:'first-response'|'streaming'|'reading'; httpStatus?:number; responseBytes?:number; limitBytes?:number; requestRuntime?:RequestRuntimeEvidence
};
export type Attempt = {
  nodeId: string; id?:string; loopId?:string; iteration?:number; label?:string; status: NodeStatus; inputs: Record<string, ArtifactValue[]>;
  contextUsage?:import('./context-usage.ts').ContextUsage; metrics?:import('./metrics.ts').InferenceMetrics; rawResponse?:string; request?: Record<string, unknown>; generation?:import('./inference.ts').GenerationResolution; outputs?: Record<string, ArtifactValue>;
  error?: string; diagnostic?: FailureDiagnostic; partial?: string; firstContentAt?: string; usage?: Record<string, number>; startedAt?: string; endedAt?: string;
  interaction?: Interaction; fingerprint?: string; pinnedFrom?: {runId:string; artifactId:string};
  component?: {type:string;version:string}; provider?: Provider; requestRuntime?:RequestRuntimeEvidence;
};
export type Run = { webCalls?:{search:number;read:number}; id: string; workflowId: string; conversationId?:string; revision: number; status: RunStatus; attempts: Attempt[]; calls: number; startedAt: string; endedAt?: string; error?: string; scope?:RunScope; groups?:GroupFrame[];
  activeMs?:number; termination?:string;
  loops?:Record<string,{iteration:number;maxIterations:number;reason?:'condition'|'iteration_limit'|'model_budget'|'chat_turn';previous?:ArtifactValue}>;
};
export type ActiveRun = Pick<Run,'id'|'workflowId'|'status'|'conversationId'>;
const authorizationBase = { webApproved:z.literal(true).optional(), privateTransferApproved:z.literal(true).optional(), planHash: z.string().min(1), approved: z.literal(true), maxCalls: z.number().int().min(0).max(20) };
export const authorizationSchema = z.union([
  z.object({ ...authorizationBase, mode: z.literal('configured'), revision:z.number().int().positive(), scope:scopeSchema.optional() }).strict(),
  z.object({ ...authorizationBase, sensitivity: z.enum(['local', 'non-sensitive', 'sensitive']) }).strict()
]);
export type Authorization = z.infer<typeof authorizationSchema>;
export type RunPlan = { webOperations?:string[]; hash: string; calls: number; destinations: Provider[]; sources: { nodeId: string; text: string }[]; derived: boolean; requiresPrivateTransfer?:boolean; privateSources?:string[]; knowledge?:import('./knowledge.ts').KnowledgeReference[] };
export type ApiError = { code: string; message: string; requestId: string };

export * from './request.ts';

export * from './inference.ts';

// Optional configuration ports are declared by the component and exposed per node.
export function manifestForNode(manifest:Manifest,node:Pick<CircuitNode,'exposedInputs'>):Manifest {
  const exposed=new Set(node.exposedInputs ?? []);
  return {...manifest,inputs:[...manifest.inputs,...(manifest.parameterPorts ?? []).filter(p=>exposed.has(p.id)).map(p=>({id:p.id,type:p.type}))]};
}

export function dependsOnLoop(graph:Workflow,id:string,seen=new Set<string>()):boolean {
  if(seen.has(id)) return false;
  seen.add(id);
  return !!graph.loops?.some(l=>l.members.includes(id)) ||
    graph.edges.some(e=>e.enabled && e.target===id && dependsOnLoop(graph,e.source,seen));
}

export * from './conversation.ts';

export * from './workflow-library.ts';

export * from './template-catalog.ts';

export * from './settings.ts';

export * from './context-preview.ts';

export * from './chat-workspace.ts';

export * from './model-research.ts';

export type ModelResearchControl=NonNullable<RunScope['modelResearch']>;

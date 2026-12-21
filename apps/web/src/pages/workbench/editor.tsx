import type {LiveReasonings} from '@circuits/contracts';
import {applyExposureEdit,projectNode} from '../../shared/node-projection.ts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {KnowledgeLibrary,knowledgeDragType,parseKnowledgeSelection,resolveKnowledgeSelection} from '../../features/knowledge/index.tsx';
import type {KnowledgeSelection} from '../../features/knowledge/index.tsx';
import {ClearExecutionData} from '../../features/execution-data-clear/index.tsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, Background, BackgroundVariant, MiniMap, useReactFlow, useStore, useNodesInitialized } from '@xyflow/react';
import type { Connection, Edge, NodeChange, EdgeChange, NodeTypes } from '@xyflow/react';
import { compatibleTypes,manifestForNode,dependsOnLoop } from '@circuits/contracts';
import type { ComponentPreset, DataTypeDescriptor, Manifest, Provider, WorkflowRecord, Run, RunPlan, RunEvent, RunScope, HumanAction, Interaction } from '@circuits/contracts';
import {HumanDraftProvider,HumanInteraction} from '../../entities/human-interaction/index.tsx';
import {OperatorDock,ContextInspector} from '../../features/operator-workspace/index.tsx';
import {WorkflowGuide,DescriptionEditor} from '../../features/workflow-guide/index.tsx';
import { CircuitCard, NodeControls, defaultNodeWidth, nodeDimensions } from '../../features/circuit-node/index.tsx';
import type { CircuitFlowNode } from '../../features/circuit-node/index.tsx';
import { FrameCard, createFrame, fitFrame, moveFrames, setMembers, groupSummary } from '../../features/group-frames/index.ts';
import type { FrameFlowNode } from '../../features/group-frames/index.ts';
import type { GroupFrame } from '@circuits/contracts';
import type { EditorProps } from './workspace.tsx';
import { copyFragment, parseFragment, pasteFragment } from '../../features/graph-clipboard/index.ts';
import { useWorkflowPersistence } from '../../features/workflow-persistence/index.ts';
import { PromptLibraryDialog } from '../../features/prompt-library/index.tsx';
import {useSettings} from '../../shared/settings-state/index.ts';
import {settingsRegistry} from '@circuits/contracts';
import {isConventionalChat,canUpgradeChatResearch,upgradeChatResearch} from '@circuits/contracts/conversation-graph';
import { api, ApiError, message } from '../../shared/api.ts';
import { MonitorMetrics } from '../../features/monitor/index.tsx';
import { ExecutionConsole } from '../../features/execution-console/index.tsx';
import { Icon } from '../../shared/icons.tsx';
import {comfortablyVisible,navigationDuration} from '../../shared/canvas-navigation/index.ts';
import type {CanvasViewport} from '../../shared/canvas-navigation/index.ts';
import { applyExecutionEvent, deliveryForEdge, executionView } from '../../shared/execution-view/index.ts';
import type { ExecutionView } from '../../shared/execution-view/index.ts';
import { SignalWire } from '../../features/signal-wire/index.tsx';
import {LoopFrame,LoopEditor,BudgetEditor} from '../../features/loop-scopes/index.tsx';
import type {LoopFlowNode} from '../../features/loop-scopes/index.tsx';
import {NodeFocus} from '../../features/node-focus/index.tsx';
import type {ChatPreferences} from '../../features/node-focus/index.tsx';
import type {FocusTarget} from '../../shared/focus-target.ts';
import type { SignalEdge } from '../../features/signal-wire/index.tsx';
import {ComponentLibrary,SaveComponentPreset,componentDragType,presetDragType,compatibleCandidates,matchesComponent} from '../../features/component-library/index.tsx';
import type {Discovery,Candidate} from '../../features/component-library/index.tsx';
import {WorkspaceRail} from '../../features/workspace-shell/index.tsx';

type BenchFlowNode=CircuitFlowNode|FrameFlowNode|LoopFlowNode;
const nodeTypes: NodeTypes = { circuit:CircuitCard, frame:FrameCard, loop:LoopFrame };
const edgeTypes = { signal:SignalWire };
const terminal = (r?: Run) => !!r && !['queued','running','waiting_for_human'].includes(r.status);
const reconcileRun = (runs:Run[],run:Run) => runs.some(r=>r.id===run.id)
  ? runs.map(r=>r.id===run.id ? run : r) : [run,...runs];
// Completed attempts are immutable within a run. Keep their references during streaming.
function reuseAttempts(previous:Run|undefined,next:Run):Run {
  if(previous?.id!==next.id) return next;
  const old=new Map(previous.attempts.filter(a=>a.id && !['queued','running','waiting_for_human'].includes(a.status)).map(a=>[a.id,a]));
  return {...next,attempts:next.attempts.map(a=>old.get(a.id) ?? a)};
}
const id = () => crypto.randomUUID();

export function Bench({railMode,setRailMode,initial,active,activeRun,probing,onSaved,onOpen,onWorkflows,onTemplates,workflowLibrary,templatesOpen,onRunStarted,onRunFinished,onStatus,tabBar,clipboard,editorRef,dock,onDock,monitor,onMonitor,onChats,onOpenChat,chatRequest,onChatClosed,onSideChat,sideMode,sideSubject,onChatRenamed,onNewChat,onChatSource,conversationTarget}:EditorProps) {
  const preferences=useSettings();
  const flow = useReactFlow();
  const zoom = useStore(s=>s.transform[2]);
  const nodesInitialized=useNodesInitialized();
  const fittedDocument=useRef<string|undefined>(undefined);
  const canvas = useRef<HTMLDivElement>(null);
  const benchRef=useRef<HTMLDivElement>(null);
  const [fullscreen,setFullscreen]=useState(false);
  const [monitorFeed,setMonitorFeed]=useState(false);
  const [canvasFollow,setCanvasFollow]=useState(false);
  const [localOverview,setOverviewMap]=useState<boolean>();
  const overviewMap=localOverview ?? Boolean(settingsRegistry.resolve(preferences.record.overrides,'canvas.overview').value);
  const [focusedGroup,setFocusedGroup]=useState<string>();
  const [navigationOpen,setNavigationOpen]=useState(false);
  const [hasPrevious,setHasPrevious]=useState(false);
  const previousViews=useRef<CanvasViewport[]>([]);
  const lastFollow=useRef<string|undefined>(undefined);
  const selectedRef=useRef<string|undefined>(undefined);
  const [fullscreenError,setFullscreenError]=useState('');
  useEffect(()=>{
    const sync=()=>setFullscreen(document.fullscreenElement===benchRef.current);
    document.addEventListener('fullscreenchange',sync);
    return ()=>document.removeEventListener('fullscreenchange',sync);
  },[]);
  async function toggleFullscreen() {
    try {
      if(document.fullscreenElement===benchRef.current) await document.exitFullscreen();
      else if(benchRef.current?.requestFullscreen) await benchRef.current.requestFullscreen();
      else setFullscreenError('Fullscreen is unavailable in this browser.');
    } catch {setFullscreenError('Fullscreen is unavailable in this browser.');}
  }

  const [presetNode,setPresetNode]=useState<{manifest:Manifest;config:Record<string,unknown>}>();
  const [presetRevision,setPresetRevision]=useState(0);
  const [catalog,setCatalog] = useState<Manifest[]>([]);
  const [types,setTypes]=useState<DataTypeDescriptor[]>([]);
  const [providers,setProviders] = useState<Provider[]>([]);
  const [selected,setSelected] = useState<string>();
  selectedRef.current=selected;
  const [focusId,setFocusId]=useState<string>();
  const [conversationSessions,setConversationSessions]=useState<Record<string,string>>({});
  const selectConversationSession=useCallback((id:string)=>{
    if(focusId) setConversationSessions(old=>old[focusId]===id?old:{...old,[focusId]:id});
  },[focusId]);
  const [focusTarget,setFocusTarget]=useState<FocusTarget>();
  const openFocus=useCallback((id:string,target?:FocusTarget)=>{setFocusTarget(target);setFocusId(id);},[]);
  const handledChat=useRef(0);
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const [selectedGroups,setSelectedGroups]=useState<string[]>([]);
  const [groupEditor,setGroupEditor]=useState(false);
  const [loopEditor,setLoopEditor]=useState<{id?:string;selection:string[]}>();
  const [budgetEditor,setBudgetEditor]=useState(false);
  const [descriptionEditor,setDescriptionEditor]=useState(false);
  const dragStart=useRef<import('@circuits/contracts').Workflow | undefined>(undefined);
  const selectingBox=useRef(false);
  const pasteCount=useRef(0);
  const pasteEvents=useRef(0);
  const [edgeSelected,setEdgeSelected] = useState<string>();
  const [library,setLibrary] = useState(false);
  const [search,setSearch] = useState('');
  const settings=preferences.category!==undefined;
  const setSettings=(open:boolean)=>{if(open) preferences.open('models',graph?.budget);else preferences.close();};
  const [knowledgeOpen,setKnowledgeOpen]=useState(false);
  const [knowledgeProfile,setKnowledgeProfile]=useState<string>();
  const [transferPlan,setTransferPlan]=useState<RunPlan>();
  const transferDecision=useRef<((approved:boolean)=>void)|undefined>(undefined);
  function decideTransfer(approved:boolean) {
    transferDecision.current?.(approved);transferDecision.current=undefined;setTransferPlan(undefined);
  }
  const [promptDialog,setPromptDialog]=useState<{nodeId?:string}>();
  const [exportDialog,setExportDialog]=useState(false);
  const [pins,setPins]=useState<Record<string,string>>({});
  const importFile=useRef<HTMLInputElement>(null);
  const [plan,setPlan] = useState<RunPlan>();
  const [planRevision,setPlanRevision] = useState<number>();
  const [previewOpen,setPreviewOpen]=useState(false);
  const [run,setRun] = useState<Run>();
  const [liveReasoning,setLiveReasoning]=useState<LiveReasonings>({});
  const viewedRun=useRef<string|undefined>(undefined);
  viewedRun.current=run?.id;
  const [activeWaiting,setActiveWaiting]=useState<Interaction>();
  const lastActive=useRef<string|undefined>(undefined);
  const [runs,setRuns] = useState<Run[]>([]);
  const [events,setEvents] = useState<RunEvent[]>([]);
  const [execution,setExecution] = useState<ExecutionView>();
  const userViewChange=useRef(false);
  const moveStart=useRef<{x:number;y:number;zoom:number} | undefined>(undefined);
  const [notice,setNotice] = useState('');
  const [providerSetupNeeded,setProviderSetupNeeded]=useState(false);
  const [busy,setBusy] = useState(false);
  const [consoleOpen,setConsoleOpen] = useState(false);
  const [consoleHeight,setConsoleHeight]=useState(220);
  const dockRef=useRef<HTMLDivElement>(null);
  const resizeStart=useRef<{y:number;height:number} | undefined>(undefined);
  const clampConsole=(height:number)=>Math.max(130,Math.min(height,window.innerHeight*0.65));
  const [pendingPort,setPendingPort] = useState<{node:string;port:string}>();
  const [palette,setPalette] = useState<{x:number;y:number;left:number;top:number}>();
  const [discovery,setDiscovery]=useState<(Discovery & {node:string;port:string;x:number;y:number;left:number;top:number})>();
  const [discoverySearch,setDiscoverySearch]=useState('');
  const [historyOpen,setHistoryOpen]=useState(false);
  const [clearOpen,setClearOpen]=useState(false);
  const executionEpoch=useRef(0);
  const [actionsOpen,setActionsOpen]=useState(false);
  const [actionPosition,setActionPosition]=useState<{left:number;top:number}>();
  const [newKey,setNewKey] = useState(0);
  const openRequest = useRef(0);
  const persistence=useWorkflowPersistence(onSaved);
  const {record,graph,bindings,contentDirty,state:saveState,error:saveError,graphRef,viewport,edit,editBindings,changed,load,flush,hold,resume,keepLocal,markConflict}=persistence;
  useEffect(()=>{
    if(!active) {handledChat.current=0;setFocusId(undefined);return;}
    if(!chatRequest) {handledChat.current=0;return;}
    if(chatRequest && chatRequest!==handledChat.current && graph && isConventionalChat(graph) &&
      catalog.some(m=>m.typeId==='core.conversation-viewer')) {
      handledChat.current=chatRequest;openFocus('viewer');
    }
  },[active,chatRequest,graph,catalog,openFocus]);
  const rememberView=useCallback(()=>{
    const v=flow.getViewport();
    previousViews.current=[...previousViews.current.slice(-9),v];setHasPrevious(true);
  },[flow]);
  const navigateNode=useCallback((nodeId:string,automatic=false)=>{
    const n=flow.getNode(nodeId);if(!n || n.type!=='circuit') return;
    if(!automatic) {setNavigationOpen(false);setCanvasFollow(false);rememberView();setFocusedGroup(undefined);userViewChange.current=true;
      setSelected(nodeId);setSelectedIds([nodeId]);setSelectedGroups([]);setEdgeSelected(undefined);}
    const w=n.measured?.width ?? Number(n.style?.width ?? 300), h=n.measured?.height ?? Number(n.style?.height ?? 350);
    const zoom=Math.max(0.8,Math.min(1.15,flow.getZoom()));
    void flow.setCenter(n.position.x+(w||300)/2,n.position.y+(h||350)/2,{zoom,duration:navigationDuration()});
  },[flow,rememberView]);
  const focusGroup=useCallback((groupId:string)=>{
    if(!graphRef.current?.groups?.some(g=>g.id===groupId)) return;
    setNavigationOpen(false);setCanvasFollow(false);rememberView();setFocusedGroup(groupId);setSelectedGroups([groupId]);setSelectedIds([]);setSelected(undefined);
    userViewChange.current=true;
    void flow.fitView({nodes:[{id:groupId}],padding:0.14,minZoom:0.1,maxZoom:1.15,duration:navigationDuration()});
  },[flow,graphRef,rememberView]);
  const fitComplete=useCallback(()=>{
    setNavigationOpen(false);setCanvasFollow(false);if(focusedGroup) setSelectedGroups([]);setFocusedGroup(undefined);setGroupEditor(false);rememberView();userViewChange.current=true;
    void flow.fitView({padding:0.22,minZoom:0.1,maxZoom:1.15,duration:navigationDuration()});
  },[flow,rememberView,focusedGroup]);
  const previousView=useCallback(()=>{
    const v=previousViews.current.pop();if(!v) return;
    setNavigationOpen(false);setCanvasFollow(false);setFocusedGroup(undefined);setHasPrevious(!!previousViews.current.length);userViewChange.current=true;
    void flow.setViewport(v,{duration:navigationDuration()});
  },[flow]);
  useEffect(()=>{
    if(!active || !record || !graph) return;
    const key=record.id+':'+newKey;
    if(fittedDocument.current===key) return;
    if(graph.nodes.length && !nodesInitialized) return;
    fittedDocument.current=key;
    if(graph.nodes.length && graph.viewport.x===0 && graph.viewport.y===0)
      void flow.fitView({padding:0.18,maxZoom:1.15});
  },[active,record?.id,graph?.viewport.x,graph?.viewport.y,graph?.nodes.length,nodesInitialized,newKey,flow]);
  useEffect(()=>{onStatus(initial.id,saveState);},[initial.id,onStatus,saveState]);
  const launchLock=useRef(false);
  const releasedChatRun=useRef<string|undefined>(undefined);
  const manifest = useCallback((type:string,version:string)=>catalog.find(m=>m.typeId===type && m.version===version),[catalog]);
  const loadProviders = useCallback(async()=>setProviders(await api<Provider[]>('/providers')),[]);
  const loadRuns = useCallback(async(workflowId:string)=>{
    const epoch=executionEpoch.current;
    const history=await api<Run[]>('/workflows/'+workflowId+'/runs');
    if(epoch===executionEpoch.current) setRuns(history);
  },[]);
  async function openRecord(r: WorkflowRecord, discard=false) {
    const request=++openRequest.current;
    try {
      const [localBindings,history,localPins]=await Promise.all([
        api<Record<string,string>>('/workflows/'+r.id+'/provider-bindings'),
        api<Run[]>('/workflows/'+r.id+'/runs'),
        api<Record<string,string>>('/workflows/'+r.id+'/pins')
      ]);
      if(request!==openRequest.current) return;
      if(persistence.recordRef.current && !discard && !await flush(true)) return;
      load(r,localBindings);setPins(localPins);setPlan(undefined);setRuns(history);setRun(history[0]);setEvents([]);
      setSelected(undefined);setSelectedIds([]);setSelectedGroups([]);setEdgeSelected(undefined);setNewKey(k=>k+1);
    } catch(e) {setNotice(message(e));}
  }
  useEffect(()=>{
    let alive=true;
    void Promise.all([api<Manifest[]>('/components'),api<Provider[]>('/providers'),api<DataTypeDescriptor[]>('/data-types')])
      .then(([ms,ps,ts])=>{if(alive) {setCatalog(ms);setProviders(ps);setTypes(ts);}})
      .catch(e=>{if(alive) setNotice(message(e));});
    void openRecord(initial);
    return ()=>{alive=false;};
    // Each editor is mounted once per workflow.
  },[]);
  useEffect(()=>{
    editorRef({
      flush:()=>flush(true),
      rename:async(name:string)=>{edit(g=>({...g,name}));return flush(true);}
    });
    return ()=>editorRef(null);
  },[editorRef,flush,edit]);
  useEffect(()=>{
    const refresh=()=>void loadProviders().catch(e=>setNotice(message(e)));
    window.addEventListener('smys-providers-changed',refresh);
    return ()=>window.removeEventListener('smys-providers-changed',refresh);
  },[loadProviders]);
  useEffect(()=>{
    if(active) void loadProviders().catch(e=>setNotice(message(e)));
  },[active,loadProviders]);
  useEffect(()=>{
    if (!run?.id) {setExecution(undefined);return;}
    setExecution(executionView(run));
    setEvents([]);
    // Keep the selected snapshot independent of the live subscription.
  },[run?.id]);
  useEffect(()=>{
    if(run?.status==='succeeded' && run.attempts.some(a=>a.component?.type==='core.apply-profile-changes' && a.status==='succeeded'))
      window.dispatchEvent(new Event('knowledge-changed'));
  },[run?.id,run?.status]);
  const observedRunId=activeRun?.workflowId===initial.id ? activeRun.id : run?.id;
  const shellStatus=activeRun?.workflowId===initial.id
    ? activeRun.status==='queued' && run?.id===activeRun.id && run.status!=='queued' ? run.status : activeRun.status
    : run?.status;
  useEffect(()=>{
    if(!observedRunId) return;
    const runId=observedRunId;
    let last=0, alive=true, timer:ReturnType<typeof setTimeout>|undefined;
    const stream = new EventSource('/api/runs/'+runId+'/events');
    stream.addEventListener('transient-reasoning',e=>{
      if(!alive) return;
      try {
        const value=JSON.parse((e as MessageEvent<string>).data) as {runId:string;attemptId:string;nodeId:string;text:string};
        if(value.runId===runId && typeof value.attemptId==='string' && typeof value.text==='string')
          setLiveReasoning(old=>({...Object.fromEntries(Object.entries(old).filter(([,v])=>v.runId===runId)),[value.attemptId]:value}));
      } catch {/* Ignore malformed transient presentation data. */}
    });
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(()=>{
        timer = undefined;
        void api<Run>('/runs/'+runId).then(r=>{if(alive) {
          if(terminal(r)) onRunFinished(r);
          setRun(current=>current?.id===runId ? reuseAttempts(current,r) : current);
          setRuns(old=>reconcileRun(old,r));
        }}).catch(e=>{if(alive) setNotice(message(e));});
      },200);
    };
    stream.onmessage = e => {
      if(!alive) return;
      const ev = JSON.parse(e.data) as RunEvent;
      if (ev.seq <= last) return;
      last = ev.seq;
      if(viewedRun.current===runId) setEvents(old=>[...old,ev].slice(-2000));
      if(['node.started','node.terminal','node.reused','human.requested','inputs.resolved','loop.iteration','run.terminal'].includes(ev.type))
        setExecution(current=>current ? applyExecutionEvent(current,runId,ev) : current);
      if (ev.type === 'run.terminal') { stream.close(); refresh(); }
      else if (activeRun?.id===runId || !terminal(run)) refresh();
    };
    stream.onerror = () => { if (alive && terminal(run)) stream.close(); };
    return ()=>{alive=false;stream.close();if(timer) clearTimeout(timer);};
    // Subscribe once per run; terminal state is reconciled from the server.
  },[observedRunId]);
  const update = useCallback((nodeId:string,config:Record<string,unknown>)=>{
    edit(g=>({...g,nodes:g.nodes.map(n=>n.id===nodeId ? {...n,config:{...n.config,...config}}:n)}));
  },[edit]);
  const inspect = useCallback((nodeId:string)=>{
    setSelected(nodeId);setSelectedIds([nodeId]);setSelectedGroups([]);setEdgeSelected(undefined);
    onDock(initial.id,{open:true,mode:'node',maximized:false});
  },[onDock,initial.id]);
  const exposeParameters=useCallback((nodeId:string,ids:string[])=>{
    const current=graphRef.current;
    const node=current?.nodes.find(n=>n.id===nodeId);
    if(!current || !node) return;
    const removed=(node.exposedInputs ?? []).filter(id=>!ids.includes(id));
    const edges=current.edges.filter(e=>e.target===nodeId && removed.includes(e.targetPort));
    if(edges.length && !window.confirm('Remove '+edges.length+' wire(s) and restore local controls?')) return;
    edit(g=>({...g,nodes:g.nodes.map(n=>n.id===nodeId?{...n,exposedInputs:ids}:n),
      edges:g.edges.filter(e=>!(e.target===nodeId && removed.includes(e.targetPort)))}));
  },[edit,graphRef]);
  const resize = useCallback((nodeId:string,size:{width:number;height:number})=>{
    edit(g=>({...g,nodes:g.nodes.map(n=>n.id===nodeId ? {...n,size}:n)}));
  },[edit]);
  const selectProvider = useCallback((nodeId:string,field:string,providerId:string)=>{
    const g=graphRef.current;
    const node=g?.nodes.find(n=>n.id===nodeId);
    if(!g || !node) return;
    if (!providerId) { update(nodeId,{[field]:''}); return; }
    const oldAlias=String(node.config[field] ?? '');
    const shared=g.nodes.some(n=>n.id!==nodeId && n.config[field]===oldAlias);
    const alias=oldAlias && !shared ? oldAlias : 'model-'+nodeId;
    editBindings(b=>({...b,[alias]:providerId}));
    edit(current=>({...current,
      nodes:current.nodes.map(n=>n.id===nodeId ? {...n,config:{...n.config,[field]:alias}}:n),
      bindings:current.bindings.some(x=>x.alias===alias) ? current.bindings : [...current.bindings,{alias,kind:'provider',label:'Local model'}]
    }));
  },[update,edit,editBindings,graphRef]);
  const ordered=useMemo(()=>Object.fromEntries((graph?.nodes ?? []).map(n=>[n.id,
    (graph?.edges ?? []).filter(e=>e.target===n.id).sort((a,b)=>a.order-b.order || a.id.localeCompare(b.id))
      .map(e=>({id:e.id,enabled:e.enabled,label:(graph?.nodes.find(s=>s.id===e.source)?.label ?? e.source)+' / '+e.sourcePort}))])),[graph]);
  const reorder=useCallback((nodeId:string,edgeId:string,offset:number)=>{
    edit(g=>{
      const list=g.edges.filter(e=>e.target===nodeId).sort((a,b)=>a.order-b.order || a.id.localeCompare(b.id));
      const i=list.findIndex(e=>e.id===edgeId), j=i+offset;
      if(i<0 || j<0 || j>=list.length) return g;
      [list[i],list[j]]=[list[j]!,list[i]!];
      const order=new Map(list.map((e,k)=>[e.id,k]));
      return {...g,edges:g.edges.map(e=>order.has(e.id)?{...e,order:order.get(e.id)!}:e)};
    });
  },[edit]);
  const submitting=useRef(new Set<string>());
  const respond=useCallback(async(interaction:Interaction,action:HumanAction)=>{
    if(submitting.current.has(interaction.id)) throw new Error('Action already being submitted');
    submitting.current.add(interaction.id);
    try {
      const r=await api<Run>('/workflows/'+initial.id+'/runs/'+interaction.runId+'/interactions/'+interaction.id,'POST',action);
      setActiveWaiting(undefined);
      setRun(current=>current?.id===r.id ? r : current);setRuns(old=>reconcileRun(old,r));
      if(terminal(r)) onRunFinished(r); else onRunStarted(r);
    } finally {submitting.current.delete(interaction.id);}
  },[initial.id,onRunFinished,onRunStarted]);
  useEffect(()=>{
    if(activeRun?.workflowId===initial.id && run?.id!==activeRun.id)
      void api<Run>('/runs/'+activeRun.id).then(setRun).catch(e=>setNotice(message(e)));
    // Select a newly active run once. Browsing history must remain stable.
  },[activeRun?.id,activeRun?.workflowId,initial.id]);
  useEffect(()=>{
    if(activeRun?.workflowId===initial.id) lastActive.current=activeRun.id;
    else if(lastActive.current) {
      lastActive.current=undefined;
      void loadRuns(initial.id).catch(e=>setNotice(message(e)));
    }
  },[activeRun?.id,activeRun?.workflowId,initial.id,loadRuns]);
  useEffect(()=>{
    let alive=true;
    if(activeRun?.workflowId===initial.id && activeRun.status==='waiting_for_human') {
      void api<Run>('/runs/'+activeRun.id).then(r=>{
        if(alive) setActiveWaiting(r.attempts.find(a=>a.status==='waiting_for_human')?.interaction);
      }).catch(e=>{if(alive) setNotice(message(e));});
    } else setActiveWaiting(undefined);
    return ()=>{alive=false;};
  },[activeRun?.id,activeRun?.status,activeRun?.workflowId,initial.id]);
  const pending=(run?.status==='waiting_for_human' && activeRun?.id===run.id
    ? run.attempts.find(a=>a.status==='waiting_for_human')?.interaction : undefined) ?? activeWaiting;
  const lastPending=useRef<string|undefined>(undefined);
  useEffect(()=>{
    if(pending && lastPending.current!==pending.id) {
      lastPending.current=pending.id;
      onDock(initial.id,{open:true,maximized:false,...(!dock.open?{mode:'operate' as const}:{})});
    }
    if(!pending) lastPending.current=undefined;
  },[pending?.id,initial.id,onDock,dock.open]);
  const dockResize=useRef<{x:number;width:number}|undefined>(undefined);
  const clampDock=(width:number)=>Math.round(Math.max(280,Math.min(width,Math.max(280,window.innerWidth*0.65),760)));
  const controls = useMemo(()=>({update,resize,inspect,focus:openFocus,providers,bindings,selectProvider,portAction,ordered,reorder,respond,promptLibrary:(nodeId:string)=>setPromptDialog({nodeId}),configs:Object.fromEntries((graph?.nodes ?? []).map(n=>[n.id,n.config]))}),[update,resize,inspect,openFocus,providers,bindings,selectProvider,portAction,graph,ordered,reorder,respond]);
  const resizeFrame=useCallback((frameId:string,position:{x:number;y:number},size:{width:number;height:number})=>{
    edit(g=>({...g,groups:g.groups?.map(f=>f.id===frameId ? {...f,position,size}:f)}));
  },[edit]);
  const graphPresentation=useMemo(()=>{
    const labels=new Map(graph?.nodes.map(n=>[n.id,n.label]));
    const incoming=new Map<string,NonNullable<typeof graph>['edges']>();
    const outgoing=new Map<string,NonNullable<typeof graph>['edges']>();
    for(const e of graph?.edges ?? []) if(e.enabled) {
      incoming.set(e.target,[...(incoming.get(e.target) ?? []),e]);
      outgoing.set(e.source,[...(outgoing.get(e.source) ?? []),e]);
    }
    return new Map((graph?.nodes ?? []).map(n=>{
      const base=manifest(n.type,n.version) ?? {typeId:n.type,version:n.version,label:'Unresolved · '+n.label,category:'Unresolved',
        description:'Unsupported component',inputs:[],outputs:[],defaults:{},fields:[],capabilities:[],behavior:'pure' as const,configSchema:{}};
      const ins=incoming.get(n.id) ?? [], outs=outgoing.get(n.id) ?? [];
      return [n.id,{manifest:manifestForNode(base,n),connectedOutputs:outs.map(e=>e.sourcePort),
        connected:Object.fromEntries(ins.map(e=>[e.targetPort,(labels.get(e.source) ?? e.source)+' / '+e.sourcePort])),
        textSource:ins.find(e=>e.targetPort==='text')?.source,
        loopSummary:base.loopState ? projectNode(graph!,n,base).loops.map(l=>l.label+' · max '+l.maxIterations).join(' · ') : undefined}];
    }));
  },[graph,manifest]);
  const attemptsByNode=useMemo(()=>new Map(run?.attempts.map(a=>[a.nodeId,a])),[run?.attempts]);
  const earlierByNode=useMemo(()=>{
    const map=new Map<string,Run['attempts'][number]>();
    for(const r of runs) if(r.id!==run?.id) for(const a of r.attempts)
      if(a.status==='succeeded' && !map.has(a.nodeId)) map.set(a.nodeId,a);
    return map;
  },[runs,run?.id]);
  const nodeCache=useRef(new Map<string,CircuitFlowNode>());
  const nodes: CircuitFlowNode[] = useMemo(()=>graph?.nodes.flatMap(n=>{
    const presentation=graphPresentation.get(n.id)!;
    const m=presentation.manifest;
    const currentAttempt=attemptsByNode.get(n.id);
    const earlier=!!run?.scope && run.scope.mode!=='workflow' && !currentAttempt;
    const a=currentAttempt ?? (earlier ? earlierByNode.get(n.id) : undefined);
    const upstream=presentation.textSource ? attemptsByNode.get(presentation.textSource) : undefined;
    return [{id:n.id,type:'circuit' as const,position:n.position,zIndex:2,selected:selectedIds.includes(n.id),dragHandle:'.node-header',
      style:nodeDimensions(m,n.size),
      data:{node:n,manifest:m,readOnly:monitor,attempt:a,canRespond:!dock.open && !!pending && pending.nodeId===n.id && a?.interaction?.id===pending.id && a?.component?.type===n.type && a?.component?.version===n.version,pinned:!!pins[n.id],earlier,
        executionStatus:execution?.runId===run?.id ? execution?.nodes[n.id] : currentAttempt?.status,
        stale:!!currentAttempt && (contentDirty || run?.revision!==record?.revision),
        connectedOutputs:presentation.connectedOutputs,connected:presentation.connected,loopSummary:presentation.loopSummary,
        preview:upstream?.status==='running' ? upstream.partial : undefined}}];
  }).map(n=>{
    const previous=nodeCache.current.get(n.id);
    const data=n.data as Record<string,unknown>, old=previous?.data as Record<string,unknown>|undefined;
    const same=previous && previous.position===n.position && previous.selected===n.selected && old &&
      Object.keys(data).every(k=>Object.is(data[k],old[k]));
    const result=same ? previous : n;
    nodeCache.current.set(n.id,result);return result;
  }) ?? [],[graph,graphPresentation,attemptsByNode,earlierByNode,run,selectedIds,pins,execution,contentDirty,record?.revision,pending,dock.open,monitor]);
  const frames:FrameFlowNode[] = useMemo(()=>(graph?.groups ?? []).map(f=>({
    id:f.id,type:'frame',position:f.position,selected:selectedGroups.includes(f.id),dragHandle:'.group-header',
    style:{width:f.size.width,height:f.size.height},zIndex:1,
    data:{frame:f,readOnly:monitor,summary:(()=>{const summary=groupSummary(f,run,execution?.runId===run?.id ? execution?.nodes : undefined);return {...summary,active:graph?.nodes.find(n=>n.id===summary.active)?.label ?? summary.active};})(),resize:resizeFrame,focus:focusGroup}
  })),[graph,selectedGroups,run,execution,resizeFrame,monitor,focusGroup]);
  const edges: SignalEdge[] = useMemo(()=>graph?.edges.map(e=>({id:e.id,source:e.source,target:e.target,sourceHandle:e.sourcePort,targetHandle:e.targetPort,
    selected:edgeSelected===e.id, type:'signal' as const,
    data:{signalType:graphPresentation.get(e.source)?.manifest.outputs.find(p=>p.id===e.sourcePort)?.type,
      activePath:(()=>{const a=attemptsByNode.get(e.target);return !!a && ['running','waiting_for_human'].includes(a.status) && Object.values(a.inputs).flat().some(v=>v.source?.nodeId===e.source && v.source.port===e.sourcePort);})(),
      inactive:(()=>{const a=attemptsByNode.get(e.source);
        return a?.status==='inactive' || (a?.status==='succeeded' && !a.outputs?.[e.sourcePort]);})(),
      delivery:deliveryForEdge(execution,run?.id,e)},
    className:(e.enabled ? 'wire' : 'wire disabled')+(()=>{
      const members=graph.groups?.find(g=>g.id===focusedGroup)?.members;
      if(!members) return '';
      const source=members.includes(e.source),target=members.includes(e.target);
      return source && target ? '' : source || target ? ' focus-boundary' : ' outside-focus';
    })()})) ?? [],[graph,edgeSelected,run,execution,graphPresentation,attemptsByNode,focusedGroup]);
  function onNodesChange(changes: NodeChange<BenchFlowNode>[]) {
    for (const c of changes) {
      if(c.type==='select' && selectingBox.current) {
        if(graphRef.current?.groups?.some(g=>g.id===c.id)) setSelectedGroups(old=>c.selected ? [...new Set([...old,c.id])] : old.filter(id=>id!==c.id));
        else setSelectedIds(old=>c.selected ? [...new Set([...old,c.id])] : old.filter(id=>id!==c.id));
        if(c.selected) {
          if(!graphRef.current?.groups?.some(g=>g.id===c.id)) setSelected(c.id);
          setEdgeSelected(undefined);onDock(initial.id,{open:true,mode:'node',maximized:false});
        }
      }
      if(c.type==='position' && c.position && !c.dragging && !dragStart.current) {
        const pos=c.position;
        const old=graphRef.current?.nodes.find(n=>n.id===c.id)?.position;
        if(old && (old.x!==pos.x || old.y!==pos.y)) edit(g=>({...g,nodes:g.nodes.map(n=>n.id===c.id ? {...n,position:pos}:n)}));
      }
    }
  }
  // React Flow emits position changes throughout a drag. Retain the visual position until the final change.
  const [measured,setMeasured] = useState<Record<string,{width:number;height:number}>>({});
  const [resizePreview,setResizePreview] = useState<Record<string,{width:number;height:number}>>({});
  const [dragPositions,setDragPositions] = useState<Record<string,{x:number;y:number}>>({});
  const loops:LoopFlowNode[]=useMemo(()=>(graph?.loops ?? []).map(loop=>{
    const members=graph!.nodes.filter(n=>loop.members.includes(n.id));
    const raw=fitFrame(members,undefined,measured);
    const regionBounds=(graph?.groups ?? []).filter(g=>g.members.some(id=>loop.members.includes(id)));
    const left=Math.min(raw.position.x,...regionBounds.map(g=>g.position.x))-24;
    const top=Math.min(raw.position.y,...regionBounds.map(g=>g.position.y))-90;
    const right=Math.max(raw.position.x+raw.size.width,...regionBounds.map(g=>g.position.x+g.size.width))+24;
    const bottom=Math.max(raw.position.y+raw.size.height,...regionBounds.map(g=>g.position.y+g.size.height))+24;
    const frame={position:{x:left,y:top},size:{width:right-left,height:bottom-top}};
    const source=members.find(n=>n.id===loop.stateSource.nodeId),target=members.find(n=>n.id===loop.stateNode);
    const middle=(n:NonNullable<typeof source>)=>n.position.y-frame.position.y+(n.size?.height ?? measured[n.id]?.height ?? 360)/2;
    const feedbackPath=source && target ? 'M '+(source.position.x-frame.position.x)+' '+middle(source)+
      ' H 12 V '+middle(target)+' H '+(target.position.x-frame.position.x) : undefined;
    return {id:loop.id,type:'loop',position:frame.position,style:frame.size,zIndex:1,draggable:false,selectable:false,
      data:{loop,feedbackPath,progress:run?.loops?.[loop.id],readOnly:monitor,focus:()=>{void flow.fitView({nodes:loop.members.map(id=>({id})),padding:0.14,maxZoom:1.15});},edit:()=>setLoopEditor({id:loop.id,selection:loop.members})}};
  }),[graph,measured,run,monitor,flow]);
  const renderedNodes = useMemo<BenchFlowNode[]>(()=>{
    const positions={...dragPositions};
    const start=dragStart.current;
    if(start) for(const f of start.groups ?? []) {
      const p=dragPositions[f.id];if(!p) continue;
      for(const n of start.nodes.filter(n=>f.members.includes(n.id)))
        positions[n.id]={x:n.position.x+p.x-f.position.x,y:n.position.y+p.y-f.position.y};
    }
    const members=graph?.groups?.find(g=>g.id===focusedGroup)?.members;
    return [...frames,...loops,...nodes].map(n=>({...n,style:resizePreview[n.id] ?? n.style,
      className:members && n.type==='circuit' && !members.includes(n.id) ? 'outside-focus' : n.className,
      measured:measured[n.id],position:positions[n.id] ?? n.position}));
  },[frames,loops,nodes,dragPositions,measured,resizePreview,graph,focusedGroup]);
  function handleNodes(changes: NodeChange<BenchFlowNode>[]) {
    if(changes.some(c=>c.type==='dimensions' && c.resizing!==undefined)) setResizePreview(old=>{
      const next={...old};
      for(const c of changes) if(c.type==='dimensions') {
        if(c.resizing && c.setAttributes && c.dimensions?.width && c.dimensions.height)
          next[c.id]={width:c.dimensions.width,height:c.dimensions.height};
        else if(c.resizing===false) delete next[c.id];
      }
      return next;
    });
    if(changes.some(c=>c.type==='dimensions' && c.dimensions)) setMeasured(old=>{
      const next={...old};
      for(const c of changes) if(c.type==='dimensions' && c.dimensions) next[c.id]=c.dimensions;
      return next;
    });
    if(changes.some(c=>c.type==='position')) setDragPositions(old=>{
      const next={...old};
      for(const c of changes) if(c.type==='position') {
        if(c.dragging && c.position) next[c.id]=c.position; else delete next[c.id];
      }
      return next;
    });
    onNodesChange(changes);
  }
  function valid(c: Connection | Edge) {
    if(!graph || !c.sourceHandle || !c.targetHandle || c.source===c.target) return false;
    const s=graph.nodes.find(n=>n.id===c.source), t=graph.nodes.find(n=>n.id===c.target);
    if(!s || !t) return false;
    const out=manifest(s.type,s.version)?.outputs.find(p=>p.id===c.sourceHandle);
    const tm=manifest(t.type,t.version);
    const input=tm && manifestForNode(tm,t).inputs.find(p=>p.id===c.targetHandle);
    if(!out || !input || !compatibleTypes(types.find(t=>t.wireId===out.type),types.find(t=>t.wireId===input.type))) return false;
    if(!input.multiple && graph.edges.some(e=>e.enabled && e.target===c.target && e.targetPort===c.targetHandle)) return false;
    const seen=new Set<string>();
    function reaches(current:string):boolean {
      if(current===c.source) return true;
      if(seen.has(current)) return false;
      seen.add(current);return graph!.edges.some(e=>e.enabled && e.source===current && reaches(e.target));
    }
    return !reaches(c.target);
  }
  function connect(c: Connection) {
    if(!valid(c) || !c.sourceHandle || !c.targetHandle) {setNotice('Ports are incompatible or the connection creates a cycle.');return;}
    edit(g=>({...g,edges:[...g.edges,{id:id(),source:c.source,sourcePort:c.sourceHandle!,target:c.target,targetPort:c.targetHandle!,enabled:true,order:Math.max(-1,...g.edges.filter(e=>e.target===c.target && e.targetPort===c.targetHandle).map(e=>e.order))+1}]}));
  }
  function portAction(nodeId:string,port:string,direction:'input'|'output') {
    if(direction==='output') {setPendingPort({node:nodeId,port});setNotice('Choose a compatible input port.');return;}
    if(!pendingPort) {setNotice('Choose an output port first.');return;}
    const connection:Connection={source:pendingPort.node,sourceHandle:pendingPort.port,target:nodeId,targetHandle:port};
    if(!valid(connection)) {setNotice('Ports are incompatible or the input is occupied.');return;}
    connect(connection);setPendingPort(undefined);setNotice('Wire connected.');
  }
  function addNode(m:Manifest, at?:{x:number;y:number},candidate?:Candidate,config?:Record<string,unknown>) {
    const rect=canvas.current?.getBoundingClientRect();
    let position=at ?? flow.screenToFlowPosition({x:(rect?.left ?? 0)+(rect?.width ?? 600)/2-100,y:(rect?.top ?? 0)+100});
    if (!at) {
      for(let i=0;i<100 && graph?.nodes.some(n=>Math.abs(n.position.x-position.x)<280 && Math.abs(n.position.y-position.y)<350);i++)
        position={x:position.x+300,y:position.y+25};
    }
    setPalette(undefined);
    const nodeId=id();
    const origin=discovery;
    if(candidate && (!origin || !graph?.nodes.some(n=>n.id===origin.node) ||
      !compatibleCandidates([m],types,origin).some(c=>c.port===candidate.port && c.configurable===candidate.configurable))) {
      setNotice('The selected port is no longer compatible.');setDiscovery(undefined);return;
    }
    if(candidate && origin?.direction==='input') {
      const target=graph?.nodes.find(n=>n.id===origin.node);
      const port=target && manifest(target.type,target.version);
      const input=port && target && manifestForNode(port,target).inputs.find(p=>p.id===origin.port);
      if(!input || (!input.multiple && graph?.edges.some(e=>e.enabled && e.target===origin.node && e.targetPort===origin.port))) {
        setNotice('The input is no longer available.');setDiscovery(undefined);return;
      }
    }
    edit(g=>{
      const node={id:nodeId,type:m.typeId,version:m.version,label:m.label,position,
        config:config ?? (m.typeId==='core.context' ? {documents:[{sourceId:nodeId+'-1',label:'Text 1',text:'',sensitivity:'normal'}]} : structuredClone(m.defaults)),
        ...(candidate?.configurable?{exposedInputs:[candidate.port]}:{})};
      const edges=[...g.edges];
      if(candidate && origin) {
        const source=origin.direction==='output'?origin.node:nodeId;
        const target=origin.direction==='output'?nodeId:origin.node;
        const sourcePort=origin.direction==='output'?origin.port:candidate.port;
        const targetPort=origin.direction==='output'?candidate.port:origin.port;
        edges.push({id:id(),source,target,sourcePort,targetPort,enabled:true,
          order:Math.max(-1,...edges.filter(e=>e.target===target && e.targetPort===targetPort).map(e=>e.order))+1});
      }
      return {...g,nodes:[...g.nodes,node],edges};
    });
    setDiscovery(undefined);setActionsOpen(false);setActionPosition(undefined);
    setSelected(nodeId);setSelectedIds([nodeId]);setEdgeSelected(undefined);
  }
  async function addKnowledge(selection:KnowledgeSelection,at?:{x:number;y:number}) {
    const m=catalog.find(m=>m.resourceSource===selection.kind);
    if(!m || monitor) {setNotice('Knowledge source is unavailable.');return;}
    try {
      const config=await resolveKnowledgeSelection(selection);
      let position=at;
      const rect=canvas.current?.getBoundingClientRect();
      if(!position && rect) {
        const size=nodeDimensions(m),zoom=flow.getZoom();
        const center=flow.screenToFlowPosition({x:rect.left+(Math.min(330,rect.width/2)+rect.width)/2,y:rect.top+rect.height/2});
        const origin={x:center.x-size.width/2,y:center.y-size.height/2};
        const occupied=(graphRef.current?.nodes ?? []).map(n=>{
          const definition=manifest(n.type,n.version);
          return {...n.position,...(definition?nodeDimensions(definition,n.size):n.size ?? {width:260,height:240})};
        });
        const candidates=Array.from({length:441},(_,i)=>{
          const x=i%21-10,y=Math.floor(i/21)-10;
          return {x:origin.x+x*(size.width+30),y:origin.y+y*(size.height+30),distance:x*x+y*y};
        }).sort((a,b)=>a.distance-b.distance);
        const free=candidates.find(p=>occupied.every(n=>p.x+size.width+20<=n.x || n.x+n.width+20<=p.x ||
          p.y+size.height+20<=n.y || n.y+n.height+20<=p.y));
        position=free?{x:free.x,y:free.y}:origin;
        const screen=flow.flowToScreenPosition(position);
        if(screen.x<rect.left+335 || screen.y<rect.top+50 || screen.x+size.width*zoom>rect.right-12 ||
          screen.y+size.height*zoom>rect.bottom-40) {
          rememberView();userViewChange.current=true;
          void flow.setCenter(position.x+size.width/2,position.y+size.height/2,{zoom,duration:navigationDuration()});
        }
      }
      addNode(m,position,undefined,config);
      setNotice(selection.kind==='profile'?'Profile source added. Enable private content in Node Focus if needed.':
        'Document source added. Enable private content in Node Focus if needed.');
    } catch(e) {setNotice(message(e));}
  }
  async function start(scope?:RunScope,propagate=false) {
    if(launchLock.current || (activeRun && activeRun.id!==releasedChatRun.current) || probing ||
      (run && !terminal(run) && run.id!==releasedChatRun.current)) return;
    launchLock.current=true;hold();setBusy(true);setNotice('');setProviderSetupNeeded(false);
    try {
      const saved=await flush(true);
      if(!saved) return;
      const p=await api<RunPlan>('/workflows/'+saved.id+'/plan','POST',{revision:saved.revision,...(scope?{scope}:{})});
      setPlan(p);setPlanRevision(saved.revision);
      if(p.requiresPrivateTransfer || p.webOperations?.length) {
        const approved=await new Promise<boolean>(resolve=>{transferDecision.current=resolve;setTransferPlan(p);});
        if(!approved) return;
      }
      const r=await api<Run>('/workflows/'+saved.id+'/runs','POST',{planHash:p.hash,approved:true,maxCalls:p.calls,mode:'configured',revision:saved.revision,
        ...(p.requiresPrivateTransfer?{privateTransferApproved:true}:{}),...(p.webOperations?.length?{webApproved:true}:{}),...(scope?{scope}:{})});
      setRun(r);onRunStarted(r);void loadRuns(saved.id);
      return r;
    } catch(e) {
      if(e instanceof ApiError && e.code==='WORKFLOW_STALE') markConflict(message(e));
      else if(!propagate) {setNotice(message(e));if(e instanceof ApiError && ['PROVIDER','TRUST_REQUIRED'].includes(e.code ?? '')) setProviderSetupNeeded(true);
        if(graph?.description) onDock(initial.id,{open:true,mode:'operate',maximized:false});}
      if(propagate) throw e;
    }
    finally {launchLock.current=false;setBusy(false);resume();}
  }
  async function sendConversation(text:string,source?:string,retry=false,context?:ChatPreferences,editId?:string,search?:import('@circuits/contracts').ChatSearch,modelResearch?:import('@circuits/contracts').ModelResearchControl) {
    if(source) {
      let previous=await api<Run>('/runs/'+source);
      if(!terminal(previous)) {
        previous=await api<Run>('/runs/'+source+'/cancel','POST',{});
        for(let i=0;!terminal(previous) && i<300;i++) {
          await new Promise(resolve=>setTimeout(resolve,100));
          previous=await api<Run>('/runs/'+source);
        }
        if(!terminal(previous)) throw new Error('The previous chat turn is still stopping.');
        setRun(previous);setRuns(old=>reconcileRun(old,previous));
      }
      releasedChatRun.current=source;onRunFinished(previous);
    }
    const r=await start({mode:'workflow',usePins:false,chatTurn:true,...(source?{continueConversationFrom:source}:{}),
      ...(retry?{retryConversation:true as const}:{}),...(search?{chatSearch:search}:{}),...(modelResearch?{modelResearch}:{}),
      ...(editId?{editConversationEvent:editId}:{}),
      ...(context?{excludedConversationEvents:context.excluded}:{}),
      ...(context?.knowledge.length?{chatKnowledge:context.knowledge}:{}),
      ...(context?.partial?{includedPartialAttempt:context.partial}:{})},true);
    if(!r) throw new Error('Chat could not be started. Check the workflow and model settings.');
    // Wait for the existing durable interaction before submitting the user's message.
    for(let i=0;i<300;i++) {
      const current=await api<Run>('/runs/'+r.id);
      const interaction=current.attempts.find(a=>a.status==='waiting_for_human')?.interaction;
      if(current.status==='waiting_for_human' && interaction) {
        await respond(interaction,{action:'choose',id:'send',values:{text,recipients:JSON.stringify(['assistant'])}});
        return;
      }
      if(terminal(current)) throw new Error(current.error ?? 'Chat stopped before accepting the message.');
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw new Error('The chat is still starting. Open the active session to continue.');
  }
  async function selectChatProvider(providerId?:string) {
    const alias=String(graphRef.current?.nodes.find(n=>n.id==='model-assistant')?.config.profileAlias ?? '');
    if(!alias) throw new Error('This chat has no model binding.');
    editBindings(old=>{const next={...old};if(providerId) next[alias]=providerId;else delete next[alias];return next;});
    if(!await flush(true)) throw new Error('Model selection could not be saved. Check the workflow save status.');
  }
  async function pinNode(nodeId:string,runId?:string) {
    if(!record) return;
    try {setPins(await api<Record<string,string>>('/workflows/'+record.id+'/pins/'+nodeId,'PUT',runId?{runId}:{}));}
    catch(e) {setNotice(message(e));}
  }
  async function createResearchCopy() {
    hold();
    try {
      const saved=await flush(true);
      if(!saved) return;
      const definition=upgradeChatResearch(saved.definition);
      const copy=await api<WorkflowRecord>('/workflows/'+saved.id+'/duplicate','POST',{revision:saved.revision,name:definition.name,allocateName:true});
      const updated=await api<WorkflowRecord>('/workflows/'+copy.id,'PUT',{revision:copy.revision,graph:{...definition,name:copy.definition.name}});
      onOpen(updated);
    } catch(e) {setNotice(message(e));} finally {resume();}
  }
  async function importGraph(definition:unknown) {
    try {
      const r=await api<WorkflowRecord>('/workflows','POST',{graph:definition});
      onOpen(r);
      setNotice('Imported as a new circuit. Bind local providers before running.');
    } catch(e) {setNotice(message(e));}
  }
  function exportGraph() {
    if(!graphRef.current) return;
    const blob=new Blob([JSON.stringify({...graphRef.current,viewport:viewport.current},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url;a.download=graphRef.current.name.replace(/[^a-zA-Z0-9_-]+/g,'-')+'.json';a.click();URL.revokeObjectURL(url);
    setExportDialog(false);
  }
  async function preview() {
    hold();
    try {
      const saved=await flush(true);
      if(saved) {
        setPlan(await api<RunPlan>('/workflows/'+saved.id+'/plan','POST',{revision:saved.revision}));
        setPlanRevision(saved.revision);
      }
    } catch(e) {if(e instanceof ApiError && e.code==='WORKFLOW_STALE') markConflict(message(e));else setNotice(message(e));} finally {resume();}
  }
  async function resolveConflict(keep:boolean) {
    if(!window.confirm(keep ? 'Replace the server version with your local edits?' : 'Discard local edits and load the server version?')) return;
    hold();
    try {
      if(keep) await keepLocal();
      else if(record) await openRecord(await api<WorkflowRecord>('/workflows/'+record.id),true);
    } catch(e) {setNotice(message(e));} finally {resume();}
  }
  async function stop() {
    if(!activeRun || activeRun.workflowId!==initial.id) return;
    setBusy(true);
    try {
      let stopped=await api<Run>('/runs/'+activeRun.id+'/cancel','POST',{});
      for(let i=0;!terminal(stopped) && i<300;i++) {
        await new Promise(resolve=>setTimeout(resolve,100));
        stopped=await api<Run>('/runs/'+activeRun.id);
      }
      setRun(current=>current?.id===stopped.id ? stopped : current);
      setRuns(old=>reconcileRun(old,stopped));
      if(terminal(stopped)) onRunFinished(stopped);else onRunStarted(stopped);
    } catch(e) {setNotice(message(e));} finally {setBusy(false);}
  }
  function removeSelected() {
    if(edgeSelected) {
      if(window.confirm('Delete selected wire?')) {edit(g=>({...g,edges:g.edges.filter(e=>e.id!==edgeSelected)}));setEdgeSelected(undefined);}
    } else if(selectedGroups.length && !selectedIds.length) {
      ungroup();
    } else if(selected && window.confirm(selectedIds.length>1 ? 'Delete selected nodes and their wires?' : 'Delete selected node and its wires?')) {
      const ids=new Set(selectedIds.length ? selectedIds : [selected]);
      edit(g=>({...g,nodes:g.nodes.filter(n=>!ids.has(n.id)),edges:g.edges.filter(e=>!ids.has(e.source) && !ids.has(e.target)),
        groups:g.groups?.map(f=>({...f,members:f.members.filter(id=>!ids.has(id))})),loops:g.loops?.filter(l=>!l.members.some(id=>ids.has(id)))}));setSelected(undefined);setSelectedIds([]);
    }
  }
  function groupSelection() {
    const g=graphRef.current;if(!g || !selectedIds.length) return;
    if(selectedIds.some(id=>g.groups?.some(f=>f.members.includes(id)))) {
      setNotice('Remove selected nodes from their current groups before creating a group.');return;
    }
    const f=createFrame(g,selectedIds,id(),undefined,measured);
    edit(g=>({...g,groups:[...(g.groups ?? []),f]}));
    setSelectedIds([]);setSelected(undefined);setSelectedGroups([f.id]);setGroupEditor(true);
  }
  function emptyGroup() {
    const rect=canvas.current?.getBoundingClientRect();
    const p=flow.screenToFlowPosition({x:(rect?.left ?? 0)+(rect?.width ?? 600)/2-180,y:(rect?.top ?? 0)+120});
    const g=graphRef.current;if(!g) return;
    const f=createFrame(g,[],id(),p);
    edit(g=>({...g,groups:[...(g.groups ?? []),f]}));
    setPalette(undefined);setLibrary(false);setSelected(undefined);setSelectedIds([]);setSelectedGroups([f.id]);setGroupEditor(true);
  }
  function ungroup() {
    edit(g=>({...g,groups:g.groups?.filter(f=>!selectedGroups.includes(f.id))}));
    setSelectedGroups([]);setGroupEditor(false);
  }
  function updateFrame(frameId:string,patch:Partial<GroupFrame>) {
    edit(g=>({...g,groups:g.groups?.map(f=>f.id===frameId ? {...f,...patch}:f)}));
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(!active || workflowLibrary) return;
      if(document.querySelector('[role=dialog]') && e.key!=='Escape') return;
      if(monitor) {
        if((e.metaKey || e.ctrlKey) && e.key==='Enter' && !settings) {e.preventDefault();if(!e.repeat) void start();}
        return;
      }
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='a' &&
        !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]') && !document.querySelector('[role=dialog]')) {
        e.preventDefault();const ids=graphRef.current?.nodes.map(n=>n.id) ?? [];
        setSelectedIds(ids);setSelected(ids.at(-1));setSelectedGroups(graphRef.current?.groups?.map(g=>g.id) ?? []);setEdgeSelected(undefined);return;
      }
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='g' && !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) {
        e.preventDefault();if(!e.repeat) groupSelection();return;
      }
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='c' &&
        !window.getSelection()?.toString() && !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) {
        const text=copySelection();
        if(text) {e.preventDefault();void navigator.clipboard?.writeText(text).catch(()=>{});}
        return;
      }
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='v' && clipboard.current &&
        !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) {
        const before=pasteEvents.current;
        setTimeout(()=>{if(before===pasteEvents.current) pasteSelection();},50);
      }
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='s') {e.preventDefault();if(!e.repeat) void flush(true);return;}
      if((e.metaKey || e.ctrlKey) && e.key==='Enter') {
        if(settings) return;
        e.preventDefault();if(!e.repeat) void start();return;
      }
      if(e.key==='Escape') {setSettings(false);setPromptDialog(undefined);setExportDialog(false);setPalette(undefined);setPendingPort(undefined);
        setDiscovery(undefined);setActionsOpen(false);setActionPosition(undefined);setHistoryOpen(false);return;}
      if((e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
      if(e.key==='/') {e.preventDefault();setLibrary(true);setTimeout(()=>document.querySelector<HTMLInputElement>('[aria-label="Search components"]')?.focus(),0);return;}
      if(e.key.toLowerCase()==='t' && edgeSelected) {e.preventDefault();if(!e.repeat) toggleEdge();return;}
      if((e.key==='Delete' || e.key==='Backspace') && (selected || edgeSelected || selectedGroups.length)) {e.preventDefault();removeSelected();}
    };
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  });
  const privateDocuments=(graph?.nodes ?? []).filter(n=>n.type==='core.context').flatMap(n=>Array.isArray(n.config.documents)?n.config.documents:[])
    .filter(d=>d && typeof d==='object' && d.sensitivity==='private').length;
  const selectedNode=graph?.nodes.find(n=>n.id===selectedIds.at(-1));
  const selectedFrame=graph?.groups?.find(f=>f.id===selectedGroups[0]);
  const attempt=run?.attempts.find(a=>a.nodeId===selected);
  const stale=!!run && (contentDirty || run.revision!==record?.revision);
  const selectedEdge=graph?.edges.find(e=>e.id===edgeSelected);
  const selectionKey=JSON.stringify([selectedIds,selectedGroups,edgeSelected]);
  const previousSelection=useRef(selectionKey);
  useEffect(()=>{
    if(graph && !selectedIds.length && !selectedGroups.length && !edgeSelected && dock.open && dock.mode==='node') {
      onDock(initial.id,{open:false,maximized:false});
      return;
    }
    if(previousSelection.current===selectionKey) return;
    previousSelection.current=selectionKey;
    const hasSelection=!!(selectedIds.length || selectedGroups.length || edgeSelected);
    if(hasSelection && (!dock.open || dock.mode==='node')) {
      if(!dock.open || dock.maximized) onDock(initial.id,{open:true,mode:'node',maximized:false});
    } else if(!hasSelection && dock.mode==='node' && dock.open) {
      onDock(initial.id,{open:false,maximized:false});
    }
  },[graph,selectionKey,selectedIds,selectedGroups,edgeSelected,dock.open,dock.mode,dock.maximized,onDock,initial.id]);
  const focusEventNode=useCallback((nodeId:string)=>navigateNode(nodeId),[navigateNode]);
  const liveRun=!!run && ['queued','running','waiting_for_human'].includes(run.status) && activeRun?.id===run.id;
  const observedActive=liveRun && execution && execution.runId===run?.id
    ? Object.entries(execution.nodes).find(([,s])=>s==='waiting_for_human' || s==='running') : undefined;
  const snapshotActive=liveRun && execution?.runId!==run?.id
    ? run?.attempts.find(a=>a.status==='waiting_for_human' || a.status==='running') : undefined;
  const liveNodeId=observedActive?.[0] ?? snapshotActive?.nodeId;
  const liveStatus=observedActive?.[1] ?? snapshotActive?.status;
  const liveActivity=liveNodeId && (liveStatus==='running' || liveStatus==='waiting_for_human')
    ? {nodeId:liveNodeId,label:graph?.nodes.find(n=>n.id===liveNodeId)?.label,status:liveStatus} : null;
  const failedAttempt=run?.attempts.find(a=>a.status==='failed');
  const activeKey=liveNodeId ? liveNodeId+':'+(execution?.attempts?.[liveNodeId] ?? '') : undefined;
  useEffect(()=>{
    if(liveRun) setCanvasFollow(Boolean(settingsRegistry.resolve(preferences.record.overrides,'canvas.follow').value));
  // Apply the global preference at the start of each observed run.
  },[liveRun,run?.id]);
  useEffect(()=>{
    if(!liveRun) {setCanvasFollow(false);lastFollow.current=undefined;return;}
    if(!canvasFollow || !liveNodeId || lastFollow.current===activeKey) return;
    lastFollow.current=activeKey;
    const n=flow.getNode(liveNodeId), rect=canvas.current?.getBoundingClientRect();
    if(!n || !rect) return;
    const bounds={...n.position,width:n.measured?.width ?? 300,height:n.measured?.height ?? 350};
    if(!comfortablyVisible(bounds,flow.getViewport(),rect.width,rect.height)) navigateNode(n.id,true);
  },[liveRun,canvasFollow,activeKey,liveNodeId,flow,navigateNode]);
  useEffect(()=>{setCanvasFollow(false);setFocusedGroup(undefined);previousViews.current=[];setHasPrevious(false);},[record?.id]);
  useEffect(()=>{
    const el=canvas.current;if(!el || !dock.open) return;
    const observer=new ResizeObserver(()=>{
      const id=selectedRef.current,n=id && flow.getNode(id),rect=el.getBoundingClientRect();
      if(!n || !rect.width || !rect.height) return;
      const bounds={...n.position,width:n.measured?.width ?? 300,height:n.measured?.height ?? 350};
      if(!comfortablyVisible(bounds,flow.getViewport(),rect.width,rect.height,20)) navigateNode(n.id,true);
    });observer.observe(el);return ()=>observer.disconnect();
  },[dock.open,flow,navigateNode]);
  function copySelection():string|undefined {
    const g=graphRef.current;
    const ids=selectedIds;
    if(!g || (!ids.length && !selectedGroups.length)) return;
    const text=copyFragment(g,ids,selectedGroups);
    clipboard.current={text,workflowId:initial.id};pasteCount.current=0;
    setNotice(selectedGroups.length ? 'Copied selection with group frames.' : 'Copied '+ids.length+' nodes.');
    return text;
  }
  function pasteSelection(text?:string) {
    const value=text ?? clipboard.current?.text;
    const g=graphRef.current;
    if(!value || !g) return;
    try {
      const fragment=parseFragment(value,catalog,types);
      const step=++pasteCount.current;
      const same=clipboard.current?.text===value && clipboard.current.workflowId===initial.id;
      const right=Math.max(...g.nodes.map(n=>{
        const m=manifest(n.type,n.version);
        return n.position.x+(n.size?.width ?? (m ? defaultNodeWidth(m) : 300));
      }));
      const sourcePositions=[...fragment.nodes,...(fragment.groups ?? [])].map(n=>n.position);
      const offset=!same && g.nodes.length ? {
        x:right+60-Math.min(...sourcePositions.map(n=>n.x)),
        y:Math.min(...g.nodes.map(n=>n.position.y))-Math.min(...sourcePositions.map(n=>n.y))
      } : {x:40*step,y:60*step};
      const result=pasteFragment(fragment,g,catalog,same,offset,id);
      if(g.nodes.length+result.nodes.length>100 || g.edges.length+result.edges.length>250 || g.bindings.length+result.bindings.length>100 || (g.groups?.length ?? 0)+result.groups.length>100)
        throw new Error('Pasted nodes exceed workflow limits.');
      edit(current=>({...current,nodes:[...current.nodes,...result.nodes],edges:[...current.edges,...result.edges],bindings:[...current.bindings,...result.bindings],groups:[...(current.groups ?? []),...result.groups],loops:[...(current.loops ?? []),...result.loops]}));
      setSelectedIds(result.groups.length ? [] : result.nodes.map(n=>n.id));setSelected(result.groups.length ? undefined : result.nodes[0]?.id);
      setSelectedGroups(result.groups.map(g=>g.id));setEdgeSelected(undefined);
      setNotice(result.unbound ? 'Pasted. Choose local providers for the copied nodes.' : 'Pasted nodes.');
    } catch(e) {setNotice(message(e));}
  }
  useEffect(()=>{
    if(!active || monitor || workflowLibrary) return;
    const copy=(e:ClipboardEvent)=>{
      if((e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
      const text=copySelection();if(text && e.clipboardData) {e.preventDefault();e.clipboardData.setData('text/plain',text);}
    };
    const paste=(e:ClipboardEvent)=>{
      pasteEvents.current++;
      if((e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
      const text=e.clipboardData?.getData('text/plain');
      if(text?.startsWith('thinking-circuits-fragment:')) {e.preventDefault();pasteSelection(text);}
      else if(!text && clipboard.current) {e.preventDefault();pasteSelection();}
    };
    window.addEventListener('copy',copy);window.addEventListener('paste',paste);
    return ()=>{window.removeEventListener('copy',copy);window.removeEventListener('paste',paste);};
  });
  function toggleEdge() {
    edit(g=>({...g,edges:g.edges.map(e=>e.id===edgeSelected ? {...e,enabled:!e.enabled}:e)}));
  }
  if(!graph || !record) return <div className="loading">{notice || 'Loading workspace…'}</div>;
  return <HumanDraftProvider><div ref={benchRef} className={'bench '+(monitor?'monitor-mode':'')}>
    {tabBar}
    <input hidden ref={importFile} type="file" accept=".json,application/json" onChange={e=>{
      const file=e.target.files?.[0];e.target.value='';
      if(file) void file.text().then(text=>{if(file.size>1048576) throw new Error('Workflow exceeds 1 MiB');return importGraph(JSON.parse(text));}).catch(err=>setNotice(message(err)));
    }}/>
    <div className="workspace">
      <div className="editor-workspace">
        <WorkspaceRail mode={railMode} change={setRailMode} items={[
          {label:'Workflows',icon:'folder',active:workflowLibrary,action:onWorkflows},
          {label:'Templates',icon:'book',active:templatesOpen,action:onTemplates},
          {label:'Nodes',icon:'cube',accessible:'Components',active:library && !monitor,action:()=>{if(monitor) onMonitor(initial.id,false);setKnowledgeOpen(false);setLibrary(!library);}},
          {label:'Prompts',icon:'book',action:()=>setPromptDialog({})},
          {label:'Knowledge',icon:'layers',active:knowledgeOpen,action:()=>{setLibrary(false);setKnowledgeProfile(undefined);setKnowledgeOpen(v=>!v);}},
          {label:'Models',icon:'model',accessible:'Providers',action:()=>setSettings(true)},
          {label:'History',icon:'history',active:historyOpen,action:()=>setHistoryOpen(v=>!v)},
          {label:'Operator',icon:'panel',accessible:'Toggle operator dock',active:dock.open,pending:!!pending,action:()=>onDock(initial.id,{open:!dock.open,maximized:false})},
          {label:'Settings',icon:'settings',active:settings,action:()=>preferences.open('general',graph.budget)}
        ]}/>
      {presetNode && <SaveComponentPreset {...presetNode} onClose={()=>setPresetNode(undefined)} onSaved={()=>{setPresetRevision(v=>v+1);setLibrary(true);setNotice('Component preset saved.');}}/>}
      {library && !monitor && <ComponentLibrary catalog={catalog} types={types} search={search} setSearch={setSearch} active={active}
        onClose={()=>setLibrary(false)} onAdd={m=>addNode(m)} onGroup={emptyGroup}
        presetRevision={presetRevision} onPreset={p=>{
          const m=manifest(p.type,p.version);if(m) addNode(m,undefined,undefined,{...structuredClone(m.defaults),...structuredClone(p.config)});
        }}/>}
      {knowledgeOpen && <KnowledgeLibrary initialProfileId={knowledgeProfile} onClose={()=>setKnowledgeOpen(false)} onAdd={monitor?undefined:s=>void addKnowledge(s)}
        onOpenWorkflow={w=>{setKnowledgeOpen(false);onOpen(w);}}/>}
      {historyOpen && <aside className="shell-popover history-popover" aria-label="Execution history">
        <div className="side-heading"><strong>Execution history</strong><button aria-label="Close history" onClick={()=>setHistoryOpen(false)}>×</button></div>
        <label>Recorded run<select aria-label="Run history" value={run?.id ?? ''} onChange={e=>{const r=runs.find(r=>r.id===e.target.value);if(r) setRun(r);}}>
          <option value="" disabled>Run history</option>{run && !runs.some(r=>r.id===run.id) && <option value={run.id}>{run.id.slice(0,8)}</option>}
          {runs.map(r=><option key={r.id} value={r.id}>{new Date(r.startedAt).toLocaleTimeString()} · {r.status}</option>)}
        </select></label>
        {!runs.length && <p>No executions yet.</p>}
      </aside>}
      <div className="canvas" ref={canvas} onClickCapture={e=>{if((e.target as HTMLElement).closest('.react-flow__controls')) userViewChange.current=true;}}
        onDragOver={e=>{if(!monitor && (e.dataTransfer.types.includes(componentDragType) || e.dataTransfer.types.includes(presetDragType) || e.dataTransfer.types.includes(knowledgeDragType))) {e.preventDefault();e.dataTransfer.dropEffect='copy';}}}
        onDrop={e=>{
          const selection=parseKnowledgeSelection(e.dataTransfer.getData(knowledgeDragType));
          if(selection && !monitor) {
            e.preventDefault();void addKnowledge(selection,flow.screenToFlowPosition({x:e.clientX,y:e.clientY}));return;
          }
          const presetId=e.dataTransfer.getData(presetDragType);
          if(presetId && !monitor) {
            e.preventDefault();
            const at=flow.screenToFlowPosition({x:e.clientX,y:e.clientY});
            void api<ComponentPreset[]>('/component-presets').then(ps=>{
              const p=ps.find(p=>p.id===presetId),m=p && manifest(p.type,p.version);
              if(p && m) addNode(m,at,undefined,{...structuredClone(m.defaults),...structuredClone(p.config)});
              else setNotice('Preset component is unavailable.');
            }).catch(err=>setNotice(message(err)));return;
          }
          const key=e.dataTransfer.getData(componentDragType);
          const m=catalog.find(m=>m.typeId+'@'+m.version===key);
          if(!m || monitor) return;
          e.preventDefault();addNode(m,flow.screenToFlowPosition({x:e.clientX,y:e.clientY}));
        }}
        onKeyDownCapture={e=>{
          const target=e.target as HTMLElement;
          if(!['Enter',' '].includes(e.key) || !target.classList.contains('react-flow__node')) return;
          const nodeId=target.getAttribute('data-id');if(!nodeId) return;
          e.preventDefault();e.stopPropagation();
          if(graph.groups?.some(f=>f.id===nodeId)) {
            setSelectedGroups(old=>e.shiftKey ? old.includes(nodeId) ? old.filter(id=>id!==nodeId) : [...old,nodeId] : [nodeId]);
            if(!e.shiftKey) {setSelectedIds([]);setSelected(undefined);}
            setEdgeSelected(undefined);return;
          }
          const next=e.shiftKey ? selectedIds.includes(nodeId) ? selectedIds.filter(id=>id!==nodeId) : [...selectedIds,nodeId] : [nodeId];
          setSelectedIds(next);setSelected(next.at(-1));setEdgeSelected(undefined);if(!e.shiftKey) setSelectedGroups([]);
          if(next.length) onDock(initial.id,{open:true,mode:'node',maximized:false});

        }}>
        <div className="canvas-top-controls">
          <div className="canvas-options">
            <label><span className="sr-only">Canvas presentation</span><select aria-label="Canvas presentation" value={monitor?'monitor':'graph'} onChange={e=>{
              if(monitor && document.fullscreenElement===benchRef.current) void document.exitFullscreen().catch(()=>{});
              onMonitor(initial.id,e.target.value==='monitor');setPalette(undefined);setLibrary(false);setConsoleOpen(false);
              setGroupEditor(false);setPendingPort(undefined);setPromptDialog(undefined);setExportDialog(false);setSettings(false);setDiscovery(undefined);
            }}><option value="graph">Graph</option><option value="monitor">Monitor Mode</option></select></label>
            <button title={fullscreen?'Exit fullscreen':'Fullscreen'} aria-label={fullscreen?'Exit fullscreen':'Fullscreen'} onClick={()=>void toggleFullscreen()}><Icon name="expand" size={16}/></button>
            {!monitor && <details className="workflow-actions"><summary title="Workflow actions" aria-label="Workflow actions"><Icon name="more" size={18}/></summary>
              <div className="shell-menu" onClick={e=>{e.currentTarget.parentElement?.removeAttribute('open');}}>
                <button onClick={()=>importFile.current?.click()}>Import</button>
                <button onClick={()=>setExportDialog(true)}>Export</button>
                {canUpgradeChatResearch(graph) && <button onClick={()=>void createResearchCopy()}>Create model-driven research copy</button>}
                <button onClick={()=>setDescriptionEditor(true)}>Edit workflow description</button>
                <button onClick={()=>{setPreviewOpen(true);void preview();}}>Preview circuit</button>
                <button onClick={()=>setBudgetEditor(true)}>Execution budgets</button>
                <button onClick={()=>setClearOpen(true)}>Clear execution data…</button>
                {!!graph.loops?.length && <label>Feedback scopes<select aria-label="Edit feedback scope" value="" onChange={e=>{
                  const loop=graph.loops?.find(l=>l.id===e.target.value);if(loop) setLoopEditor({id:loop.id,selection:loop.members});
                }}><option value="">Select scope</option>{graph.loops.map(l=><option key={l.id} value={l.id}>{l.label}</option>)}</select></label>}
                {clipboard.current && <button onClick={()=>pasteSelection()}>Paste nodes</button>}
              </div></details>}
        {!monitor && (selectedNode || selectedFrame) && <div className="context-actions" style={actionPosition ? {position:"absolute",left:actionPosition.left-12,top:actionPosition.top-10} : undefined}>
          <button className="context-trigger" aria-expanded={actionsOpen} onClick={()=>{setActionsOpen(v=>!v);setActionPosition(undefined);}}>
            <Icon name="more" size={16}/> {selectedFrame?'Group actions':'Node actions'}</button>
          {actionsOpen && <div className="shell-menu context-menu">
            {selectedNode && <>
              {!!manifest(selectedNode.type,selectedNode.version)?.presetFields?.length && <button onClick={()=>{
                const m=manifest(selectedNode.type,selectedNode.version);
                if(m) setPresetNode({manifest:m,config:structuredClone(selectedNode.config)});
                setActionsOpen(false);
              }}>Save as preset</button>}
              <button onClick={()=>{inspect(selectedNode.id);setActionsOpen(false);}}>Inspect</button>
              <button onClick={()=>{const text=copySelection();if(text) void navigator.clipboard?.writeText(text).catch(()=>{});setActionsOpen(false);}}>Copy {selectedIds.length>1 ? selectedIds.length+' nodes' : 'node'}</button>
              <button title={dependsOnLoop(graph,selectedNode.id)?'Run the complete workflow for loop results':undefined} disabled={dependsOnLoop(graph,selectedNode.id) || busy || !!activeRun || probing || (!!run && !terminal(run))} onClick={()=>{setActionsOpen(false);void start({mode:'node',nodeId:selectedNode.id,...(run?{runId:run.id}:{})});}}>Run Node</button>
              <button title={dependsOnLoop(graph,selectedNode.id)?'Run the complete workflow for loop results':undefined} disabled={dependsOnLoop(graph,selectedNode.id) || busy || !!activeRun || probing || (!!run && !terminal(run))} onClick={()=>{setActionsOpen(false);void start({mode:'upstream',nodeId:selectedNode.id});}}>Run Upstream</button>
              {attempt?.status==='succeeded' && run && !dependsOnLoop(graph,selectedNode.id) && <button title={'Repeat inputs from run '+run.id.slice(0,8)+' with current settings'} onClick={()=>{setActionsOpen(false);void start({mode:'replay',nodeId:selectedNode.id,runId:run.id});}}>Rerun inputs</button>}
              {pins[selectedNode.id] ? <button onClick={()=>{setActionsOpen(false);void pinNode(selectedNode.id);}}>Unpin</button> :
                attempt?.status==='succeeded' && !dependsOnLoop(graph,selectedNode.id) && Object.keys(attempt.outputs ?? {}).length===1 && run &&
                <button onClick={()=>{setActionsOpen(false);void pinNode(selectedNode.id,run.id);}}>Pin Output</button>}
              <button onClick={()=>{
                const node={...structuredClone(selectedNode),id:id(),position:{x:selectedNode.position.x+40,y:selectedNode.position.y+60}};
                if(node.type==='core.context' && Array.isArray(node.config.documents))
                  node.config.documents=node.config.documents.map(d=>({...d,sourceId:crypto.randomUUID()}));
                edit(g=>({...g,nodes:[...g.nodes,node]}));setSelected(node.id);setSelectedIds([node.id]);setActionsOpen(false);
              }}>Duplicate</button>
              <button onClick={()=>{groupSelection();setActionsOpen(false);}}>Group Selection</button>
              <button disabled={selectedIds.length<2 || selectedIds.some(id=>graph.loops?.some(l=>l.members.includes(id)))}
                onClick={()=>{setLoopEditor({selection:selectedIds});setActionsOpen(false);}}>Create feedback scope</button>
              {!!graph.groups?.length && <label>Move to group<select aria-label="Move selection to group" value="" onChange={e=>{
                const target=e.target.value;
                edit(g=>({...g,groups:setMembers(g.groups ?? [],target,[...(g.groups?.find(f=>f.id===target)?.members ?? []),...selectedIds])}));
                setActionsOpen(false);
              }}><option value="">Choose group…</option>{graph.groups.map(f=><option key={f.id} value={f.id}>{f.title}</option>)}</select></label>}
              {graph.groups?.some(f=>f.members.some(id=>selectedIds.includes(id))) && <button onClick={()=>{
                edit(g=>({...g,groups:g.groups?.map(f=>({...f,members:f.members.filter(id=>!selectedIds.includes(id))}))}));setActionsOpen(false);
              }}>Remove from group</button>}
              <button onClick={()=>{removeSelected();setActionsOpen(false);}}>Delete</button>
            </>}
            {selectedFrame && <>
              <button onClick={()=>{setGroupEditor(!groupEditor);setActionsOpen(false);}}>Group settings</button>
              <button onClick={()=>{const text=copySelection();if(text) void navigator.clipboard?.writeText(text).catch(()=>{});setActionsOpen(false);}}>Copy group</button>
              <button onClick={()=>{
                const text=copyFragment(graph,[],[selectedFrame.id]);
                clipboard.current={text,workflowId:initial.id};pasteCount.current=0;pasteSelection(text);setActionsOpen(false);
              }}>Duplicate group</button>
              <button onClick={()=>{updateFrame(selectedFrame.id,fitFrame(graph.nodes.filter(n=>selectedFrame.members.includes(n.id)),selectedFrame.position,measured));setActionsOpen(false);}}>Fit to Contents</button>
              <button onClick={()=>{ungroup();setActionsOpen(false);}}>Ungroup</button>

            </>}
          </div>}
        </div>}
          </div>
          <div className="execution-controls">
            <span className="execution-state run-state" role="status"><i className={'execution-light '+(shellStatus ?? '')}/>
              {activeRun?.workflowId===initial.id?shellStatus?.replaceAll('_',' '):run ? run.status+' · '+run.calls+' calls' : 'Not run yet'}</span>
            <button className="primary" title="Run workflow (Cmd/Ctrl+Enter)" onClick={()=>void start()}
              disabled={busy || !!activeRun || probing || (!!run && !terminal(run))}><Icon name="play" size={15}/> Run</button>
            <button className="stop" onClick={()=>void stop()} disabled={activeRun?.workflowId!==initial.id}><Icon name="stop" size={15}/> Stop</button>
            {isConventionalChat(graph) && <button onClick={onChats}>Chats</button>}
            {graph.nodes.filter(n=>manifest(n.type,n.version)?.renderer==='conversation').map(n=>
              <button key={n.id} onClick={()=>openFocus(n.id)}>Conversation</button>)}
            <button aria-label="Operator dock" aria-pressed={dock.open} title="Operator dock" onClick={()=>onDock(initial.id,{open:!dock.open,mode:'operate',maximized:false})}><Icon name="panel" size={16}/></button>
          </div>
        </div>

        {pending && !dock.open && !graph.nodes.some(n=>n.id===pending.nodeId && run?.attempts.some(a=>a.nodeId===n.id &&
          a.interaction?.id===pending.id && a.component?.type===n.type && a.component?.version===n.version)) &&
          <div className="pending-fallback"><p>Waiting in the saved execution snapshot</p>
            <HumanInteraction key={pending.id} interaction={pending} onAction={a=>respond(pending,a)}/></div>}
        {run?.status==='succeeded' && run.attempts.filter(a=>a.component?.type==='core.apply-profile-changes' && a.status==='succeeded').map(a=>{
          const result=a.outputs?.result?.value as {profileId?:string;changed?:number}|undefined;
          return result?.profileId ? <div className="pending-fallback" key={a.id}><span>Profile changes applied · {result.changed ?? 0} sections</span>
            <button onClick={()=>{window.dispatchEvent(new Event('knowledge-changed'));setKnowledgeProfile(result.profileId);setKnowledgeOpen(true);}}>Open Profile</button></div> : null;
        })}
        {run?.status==='limited' && run.error==='Active execution duration exhausted' && <div className="pending-fallback" role="alert">
          <p>Workflow active-time budget reached. Provider request deadlines are separate.</p>
          {!monitor ? <button onClick={()=>setBudgetEditor(true)}>Edit execution budget</button> :
            <button onClick={()=>{onMonitor(initial.id,false);setBudgetEditor(true);}}>Open Graph and edit budget</button>}
        </div>}
        {monitor && <div className="monitor-status">
          <span>{run?.status.replaceAll('_',' ') ?? 'Not run yet'}</span>
          <MonitorMetrics run={run} catalog={catalog} nodeCount={graph.nodes.length} activity={liveActivity}/>
          {liveNodeId && <button onClick={()=>navigateNode(liveNodeId)}>Locate active</button>}
          {liveNodeId && run?.groups?.filter(g=>g.members.includes(liveNodeId)).map(g=><button key={g.id} onClick={()=>focusGroup(g.id)}>{g.title}</button>)}
          {failedAttempt && <button onClick={()=>navigateNode(failedAttempt.nodeId)}>Locate failure</button>}
          {liveRun && <label className="dock-follow"><input type="checkbox" checked={canvasFollow} onChange={e=>{setCanvasFollow(e.target.checked);lastFollow.current=undefined;}}/> Follow canvas</label>}
          {pending && <button onClick={()=>onDock(initial.id,{open:true,mode:'operate',maximized:false})}>Human input required</button>}
          <button aria-pressed={monitorFeed} onClick={()=>setMonitorFeed(v=>!v)}>Events</button>
          {fullscreenError && <span role="status">{fullscreenError}</span>}
        </div>}
        {monitor && monitorFeed && <div className="monitor-feed"><ExecutionConsole events={events} run={run}
          names={Object.fromEntries(graph.nodes.map(n=>[n.id,n.label]))} onFocus={focusEventNode}/></div>}
        <div className="canvas-scale" onClickCapture={e=>{
          const target=e.target as HTMLElement;
          if(!target.closest('.card-content') || target.closest('button, .react-flow__handle')) return;
          const nodeId=target.closest('.react-flow__node-circuit')?.getAttribute('data-id');
          if(!nodeId || e.shiftKey || e.metaKey || e.ctrlKey) return;
          setSelected(nodeId);setSelectedIds([nodeId]);setSelectedGroups([]);setEdgeSelected(undefined);
          onDock(initial.id,{open:true,mode:'node',maximized:false});
        }} style={{'--canvas-inverse':Math.min(3.2,1/zoom)} as React.CSSProperties}>
        <NodeControls.Provider value={controls}>
          <ReactFlow<BenchFlowNode> nodesDraggable={!monitor} nodesConnectable={!monitor} selectionOnDrag={!monitor} key={newKey} nodes={renderedNodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={handleNodes}
            multiSelectionKeyCode={['Meta','Control']}
            onEdgesChange={(changes:EdgeChange[])=>{for(const c of changes) if(c.type==='select') {
              if(c.selected) {setEdgeSelected(c.id);setSelected(undefined);setSelectedIds([]);setSelectedGroups([]);}
              else setEdgeSelected(old=>old===c.id?undefined:old);
            }}}
            onConnect={connect} isValidConnection={valid}
            onConnectEnd={(event,state)=>{
              if(monitor || state.isValid || !state.fromHandle?.id || !state.fromNode || state.toNode) return;
              const point='changedTouches' in event ? event.changedTouches[0] : event;
              if(!point || !document.elementFromPoint(point.clientX,point.clientY)?.classList.contains('react-flow__pane')) return;
              const rect=canvas.current?.getBoundingClientRect();if(!rect) return;
              const node=graph.nodes.find(n=>n.id===state.fromNode?.id);
              const m=node && manifest(node.type,node.version);
              const direction=state.fromHandle.type==='source'?'output':'input';
              const port=direction==='output'?m?.outputs.find(p=>p.id===state.fromHandle?.id):
                m && node && manifestForNode(m,node).inputs.find(p=>p.id===state.fromHandle?.id);
              if(!node || !port) return;
              const pos=flow.screenToFlowPosition({x:point.clientX,y:point.clientY});
              setDiscovery({...pos,node:node.id,port:port.id,type:port.type,direction,
                left:Math.max(4,Math.min(point.clientX-rect.left,rect.width-300)),top:Math.max(45,Math.min(point.clientY-rect.top,rect.height-290))});
              setDiscoverySearch('');setPalette(undefined);
            }}
            onNodeContextMenu={(e,n)=>{
              if(monitor || n.type==='loop') return;e.preventDefault();
              if(n.type==='frame') {setSelectedGroups([n.id]);setSelected(undefined);setSelectedIds([]);}
              else {setSelected(n.id);setSelectedIds([n.id]);setSelectedGroups([]);}
              setEdgeSelected(undefined);setActionsOpen(true);
              const rect=canvas.current?.getBoundingClientRect();
              if(rect) setActionPosition({left:Math.max(4,Math.min(e.clientX-rect.left,rect.width-235)),top:Math.max(48,Math.min(e.clientY-rect.top,rect.height-360))});
            }}
            onPaneClick={()=>{setSelected(undefined);setSelectedIds([]);setSelectedGroups([]);setGroupEditor(false);setEdgeSelected(undefined);setActionsOpen(false);setActionPosition(undefined);setDiscovery(undefined);}}
            onSelectionStart={()=>{selectingBox.current=true;setSelectedIds([]);}}
            onSelectionEnd={()=>{selectingBox.current=false;}}
            onNodeDragStart={()=>{dragStart.current=graphRef.current ? structuredClone(graphRef.current) : undefined;}}
            onNodeDragStop={(_,n,dragged)=>{
              const start=dragStart.current;dragStart.current=undefined;
              if(start) {
                const positions=Object.fromEntries((dragged.length ? dragged : [n]).map(d=>[d.id,d.position]));
                edit(g=>moveFrames(g,positions));
              }
              setDragPositions({});
            }}
            onNodeClick={(e,n)=>{
              setCanvasFollow(false);setActionsOpen(false);setActionPosition(undefined);
              if(n.type==='loop') return;
              if(n.type==='frame') {
                if(monitor) return;
                setSelectedGroups(old=>e.shiftKey || e.metaKey || e.ctrlKey ? old.includes(n.id) ? old.filter(id=>id!==n.id) : [...old,n.id] : [n.id]);
                if(!(e.shiftKey || e.metaKey || e.ctrlKey)) {setSelected(undefined);setSelectedIds([]);}
                setEdgeSelected(undefined);
                onDock(initial.id,{open:true,mode:'node',maximized:false});return;
              }
              const next=e.shiftKey || e.metaKey || e.ctrlKey
                ? selectedIds.includes(n.id) ? selectedIds.filter(id=>id!==n.id) : [...selectedIds,n.id]
                : [n.id];
              setSelectedIds(next);setSelected(next.at(-1));
              if(!(e.shiftKey || e.metaKey || e.ctrlKey)) setSelectedGroups([]);
              setEdgeSelected(undefined);
              if(next.length) onDock(initial.id,{open:true,mode:'node',maximized:false});
            }} onEdgeClick={(_,e)=>{
              setEdgeSelected(e.id);setSelected(undefined);setSelectedIds([]);setSelectedGroups([]);
              onDock(initial.id,{open:true,mode:'node',maximized:false});
            }}
            onNodeDoubleClick={(_,n)=>{if(n.type==='frame' && !monitor) setGroupEditor(true);}}
            onMoveStart={(event,v)=>{if(event) setCanvasFollow(false);moveStart.current=event || userViewChange.current ? v : undefined;}}
            onMoveEnd={(event,v)=>{
              const start=moveStart.current;moveStart.current=undefined;userViewChange.current=false;
              if((event || start) && start && (Math.abs(v.x-start.x)>0.01 || Math.abs(v.y-start.y)>0.01 || Math.abs(v.zoom-start.zoom)>0.0001)) {
                viewport.current=v;changed(true);
              }
            }}
            defaultViewport={graph.viewport} minZoom={0.1} maxZoom={2} deleteKeyCode={null}
            onDoubleClick={e=>{if(!monitor && (e.target as HTMLElement).classList.contains('react-flow__pane')) {
              const rect=canvas.current!.getBoundingClientRect();
              const pos=flow.screenToFlowPosition({x:e.clientX,y:e.clientY});
              setPalette({...pos,left:Math.min(e.clientX-rect.left,rect.width-220),top:Math.min(e.clientY-rect.top,rect.height-220)});setSearch('');
            }}}
            zoomOnDoubleClick={false}>
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#8c8173" />
            {overviewMap && <MiniMap className="circuit-minimap" ariaLabel="Circuit overview" pannable zoomable
              onClick={(_,point)=>{setCanvasFollow(false);rememberView();userViewChange.current=true;
                void flow.setCenter(point.x,point.y,{zoom:flow.getZoom(),duration:navigationDuration()});}}
              onNodeClick={(event,n)=>{if(n.type==='circuit' || n.type==='frame') {
                event.stopPropagation();if(n.type==='circuit') navigateNode(n.id);else focusGroup(n.id);
              }}}
              nodeColor={n=>n.type==='frame' ? ({cyan:'#358c99',violet:'#826cba',amber:'#a4824c',red:'#a85b5b',green:'#488b6d'}[String(graph.groups?.find(g=>g.id===n.id)?.color)] ?? '#358c99') :
                n.type==='loop' ? 'transparent' : ({running:'#45dbea',waiting_for_human:'#efb467',failed:'#e06d69',succeeded:'#68d5a0'}[String(execution?.nodes[n.id])] ?? '#64737e')}
              maskColor="#10171baa" nodeStrokeWidth={2}/> }
          </ReactFlow>
        </NodeControls.Provider></div>
        {!monitor && !graph.nodes.length && !library && !palette && !discovery && <div className="blank-canvas-help">
          <strong>Build your first circuit</strong>
          <p>Add Text Input, LLM Inference and Markdown Viewer from Nodes. Connect text to the model’s input, then its response to the viewer.</p>
          <button onClick={()=>setLibrary(true)}>Browse nodes</button>
        </div>}
        {!monitor && discovery && <div className="canvas-palette discovery-palette" style={{left:discovery.left,top:discovery.top}}>
          <strong>Connect a component</strong><small>Compatible with {discovery.type}</small>
          <input autoFocus aria-label="Search compatible components" value={discoverySearch} onChange={e=>setDiscoverySearch(e.target.value)}/>
          {compatibleCandidates(catalog,types,discovery).filter(c=>matchesComponent(c.manifest,discoverySearch,types)).map(c=>
            <button key={c.manifest.typeId+c.manifest.version+c.port} onClick={()=>addNode(c.manifest,{x:discovery.x,y:discovery.y},c)}>
              {c.manifest.label} · {c.port}{c.configurable?' · Expose & connect':''}</button>)}
          {!compatibleCandidates(catalog,types,discovery).filter(c=>matchesComponent(c.manifest,discoverySearch,types)).length &&
            <small>No compatible components match. Try another search.</small>}
          <button onClick={()=>setDiscovery(undefined)}>Cancel</button>
        </div>}
        {!monitor && palette && <div className="canvas-palette" style={{left:palette.left,top:palette.top}}>
          <input autoFocus aria-label="Find component" placeholder="Find component…" value={search} onChange={e=>setSearch(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter') {const m=catalog.find(m=>(m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase()));if(m) addNode(m,{x:palette.x,y:palette.y});}}} />
          {catalog.filter(m=>(m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase())).map(m=><button key={m.typeId} onClick={()=>addNode(m,{x:palette.x,y:palette.y})}>{m.label}</button>)}
          <button onClick={emptyGroup}>Group Frame</button>
          <button onClick={()=>setPalette(undefined)}>Close</button>
        </div>}
        {loopEditor && <LoopEditor key={loopEditor.id ?? 'new'} graph={graph} catalog={catalog} selection={loopEditor.selection}
          existing={graph.loops?.find(l=>l.id===loopEditor.id)} close={()=>setLoopEditor(undefined)}
          save={loop=>edit(g=>({...g,loops:[...(g.loops ?? []).filter(l=>l.id!==loop.id),loop]}))}
          remove={loopId=>edit(g=>{
            const state=g.loops?.find(l=>l.id===loopId)?.stateNode;
            return {...g,loops:g.loops?.filter(l=>l.id!==loopId),nodes:g.nodes.filter(n=>n.id!==state),
              edges:g.edges.filter(e=>e.source!==state && e.target!==state)};
          })}/>}
        {budgetEditor && <BudgetEditor graph={graph} close={()=>setBudgetEditor(false)} save={budget=>edit(g=>{const next={...g};if(budget) next.budget=budget;else delete next.budget;return next;})}/>}
        {!monitor && groupEditor && selectedFrame && <div className="frame-settings">
                <label>Title<input maxLength={200} value={selectedFrame.title} onChange={e=>updateFrame(selectedFrame.id,{title:e.target.value || 'Group Frame'})}/></label>
                <label>Description<textarea maxLength={2000} value={selectedFrame.description ?? ''} onChange={e=>updateFrame(selectedFrame.id,{description:e.target.value})}/></label>
                <label>Color<select aria-label="Color" value={selectedFrame.color} onChange={e=>updateFrame(selectedFrame.id,{color:e.target.value as GroupFrame['color']})}>
                  {(['cyan','violet','amber','red','green'] as const).map(c=><option key={c}>{c}</option>)}</select></label>
                <label>Fill opacity<input type="range" min="0.02" max="0.25" step="0.01" value={selectedFrame.opacity} onChange={e=>updateFrame(selectedFrame.id,{opacity:Number(e.target.value)})}/></label>
                {(['width','height'] as const).map(k=><label key={k}>{k}<input type="number" min={k==='width'?160:100} max={20000} value={selectedFrame.size[k]} onChange={e=>{
                  const v=Number(e.target.value);if(v>=(k==='width'?160:100) && v<=20000) updateFrame(selectedFrame.id,{size:{...selectedFrame.size,[k]:v}});
                }}/></label>)}
                <p>{selectedFrame.members.length} members</p>
              </div>}
        {(navigationOpen || focusedGroup) && <div className="canvas-navigation" aria-label="Canvas navigation">
          {focusedGroup && <span>Group · {graph.groups?.find(g=>g.id===focusedGroup)?.title}</span>}
          {navigationOpen && <>
            <button disabled={!liveNodeId} onClick={()=>{if(liveNodeId) navigateNode(liveNodeId);}}>Locate active</button>
            <button disabled={!pending} onClick={()=>{if(pending) navigateNode(pending.nodeId);}}>Locate waiting</button>
            <button disabled={!failedAttempt} onClick={()=>{if(failedAttempt) navigateNode(failedAttempt.nodeId);}}>Locate failure</button>
            <button disabled={!selected} onClick={()=>{if(selected) navigateNode(selected);}}>Focus selected</button>
            <button disabled={!selectedFrame} onClick={()=>{if(selectedFrame) focusGroup(selectedFrame.id);}}>Focus selected group</button>
            <button onClick={fitComplete}>Fit complete workflow</button>
            <button disabled={!hasPrevious} onClick={previousView}>Previous viewport</button>
            <label><input type="checkbox" checked={canvasFollow} disabled={!liveRun} onChange={e=>{setCanvasFollow(e.target.checked);lastFollow.current=undefined;}}/> Follow execution on canvas</label>
            <label><input type="checkbox" checked={overviewMap} onChange={e=>setOverviewMap(e.target.checked)}/> Overview map</label>
          </>}
          {focusedGroup && <button onClick={fitComplete}>Exit group focus</button>}
        </div>}
        <div className="canvas-bottom">
          {!monitor && <button aria-pressed={consoleOpen} title="Toggle execution console" aria-label="Toggle execution console" onClick={()=>setConsoleOpen(!consoleOpen)}><Icon name="terminal" size={16}/> Console</button>}
          <button className="canvas-save" data-state={saveState} title={saveError || 'Save workflow (Cmd/Ctrl+S)'} aria-live="polite" onClick={()=>void flush(true)}>
            {saveState==='saving' || saveState==='pending'?'Saving':saveState==='failed' || saveState==='conflict'?'Save failed':'Saved'}</button>
          <button aria-label="Zoom out" title="Zoom out" onClick={()=>{userViewChange.current=true;void flow.zoomOut();}}><Icon name="minus" size={15}/></button>
          <span className="zoom-readout" aria-label="Canvas zoom">{Math.round(zoom*100)}%</span>
          <button aria-label="Zoom in" title="Zoom in" onClick={()=>{userViewChange.current=true;void flow.zoomIn();}}><Icon name="plus" size={15}/></button>
          <button className="react-flow__controls-fitview" aria-label="Fit View" title="Fit View" onClick={fitComplete}><Icon name="fit" size={16}/></button>
          <button aria-expanded={navigationOpen} onClick={()=>setNavigationOpen(v=>!v)}>Navigate</button>
        </div>
      </div>
      </div>
      {dock.open && <div className={'operator-panel '+(dock.maximized?'panel-maximized':'')} style={{width:clampDock(dock.width)}}>
        {!dock.maximized && <div className="operator-resize" role="separator" aria-label="Resize operator dock" aria-orientation="vertical"
          aria-valuemin={280} aria-valuemax={clampDock(760)} aria-valuenow={clampDock(dock.width)} tabIndex={0}
          onPointerDown={e=>{dockResize.current={x:e.clientX,width:e.currentTarget.parentElement!.getBoundingClientRect().width};e.currentTarget.setPointerCapture(e.pointerId);}}
          onPointerMove={e=>{if(dockResize.current) onDock(initial.id,{width:clampDock(dockResize.current.width+dockResize.current.x-e.clientX)});}}
          onPointerUp={e=>{dockResize.current=undefined;e.currentTarget.releasePointerCapture(e.pointerId);}}
          onPointerCancel={()=>{dockResize.current=undefined;}}
          onKeyDown={e=>{if(e.key==='ArrowLeft' || e.key==='ArrowRight') {e.preventDefault();onDock(initial.id,{width:clampDock(dock.width+(e.key==='ArrowLeft'?30:-30))});}}}/>}
        <OperatorDock hasSelection={!!(selectedIds.length || selectedGroups.length || edgeSelected)} guide={<WorkflowGuide graph={graph} record={record} saveState={saveState} catalog={catalog}
          executing={!!run && !terminal(run)}
          providers={providers} bindings={bindings} readOnly={monitor} update={update} selectProvider={selectProvider}
          bind={(alias,providerId)=>editBindings(b=>({...b,[alias]:providerId}))} configureProviders={()=>setSettings(true)}
          openKnowledge={()=>{setKnowledgeProfile(undefined);setKnowledgeOpen(true);}}
          toggleWire={(edgeId,enabled)=>edit(g=>({...g,edges:g.edges.map(e=>e.id===edgeId?{...e,enabled}:e)}))}
          locate={navigateNode} focusGroup={focusGroup} inspect={inspect}/>}
          inspectionTitle={selectedIds.length+selectedGroups.length>1 ? (selectedIds.length+selectedGroups.length)+' objects selected' :
            selectedEdge ? 'Connection' : selectedNode?.label ?? selectedFrame?.title ?? graph.name}
          contextInspector={<ContextInspector key={selectionKey+'/'+(run?.id ?? '')} graph={graph} catalog={catalog} ids={selectedIds} groups={selectedGroups} edgeId={edgeSelected} run={run}
            stale={stale} historical={!!run && run.id!==runs[0]?.id} providers={providers} bindings={bindings} readOnly={monitor}
            update={update} selectProvider={selectProvider} openFocus={openFocus} locate={navigateNode} focusGroup={focusGroup}
            editGroup={()=>selectedIds.length>1 ? groupSelection() : setGroupEditor(true)}
            expose={node=>edit(g=>applyExposureEdit(g,catalog,node))}
            remove={removeSelected} toggleWire={toggleEdge}/>}
          openFocus={openFocus} readOnly={monitor} graph={graph} catalog={catalog} run={run} runs={runs} pending={pending}
          dock={dock} change={patch=>onDock(initial.id,patch)} stale={stale} historical={!!run && run.id!==runs[0]?.id}
          probing={probing}
          selectRun={id=>{const r=runs.find(r=>r.id===id);if(r) setRun(r);}}
          update={update} respond={respond} locate={focusEventNode}
          evidence={nodeId=>openFocus(nodeId,'evidence')}/>
      </div>}
    </div>
    {!monitor && consoleOpen && <div ref={dockRef} className={'dock '+(consoleOpen?'console-open':'')} style={consoleOpen?{height:consoleHeight}:undefined}>
      {consoleOpen && <div className="dock-resize" role="separator" aria-label="Resize execution console" aria-orientation="horizontal"
        aria-valuemin={130} aria-valuemax={Math.round(window.innerHeight*0.65)} aria-valuenow={Math.round(consoleHeight)} tabIndex={0}
        onPointerDown={e=>{resizeStart.current={y:e.clientY,height:dockRef.current?.getBoundingClientRect().height ?? consoleHeight};e.currentTarget.setPointerCapture(e.pointerId);}}
        onPointerMove={e=>{if(resizeStart.current) setConsoleHeight(clampConsole(resizeStart.current.height+resizeStart.current.y-e.clientY));}}
        onPointerUp={e=>{resizeStart.current=undefined;e.currentTarget.releasePointerCapture(e.pointerId);}}
        onPointerCancel={()=>{resizeStart.current=undefined;}}
        onKeyDown={e=>{if(e.key==='ArrowUp' || e.key==='ArrowDown') {e.preventDefault();setConsoleHeight(h=>clampConsole(h+(e.key==='ArrowUp'?30:-30)));}}}/>}
      {consoleOpen && <ExecutionConsole events={events} run={run}
        names={Object.fromEntries(graph.nodes.map(n=>[n.id,n.label]))} onFocus={focusEventNode}/>}
    </div>}
    {notice && <div className="toast" role="status">{notice}
      {providerSetupNeeded && <button onClick={()=>{setProviderSetupNeeded(false);setNotice('');preferences.open('models',graph.budget);}}>Configure provider</button>}
      <button onClick={()=>{setNotice('');setProviderSetupNeeded(false);}} aria-label="Dismiss message">×</button></div>}
    {previewOpen && <SurfaceDialog title="Circuit preview" onClose={()=>setPreviewOpen(false)}>
      {plan ? <>{(contentDirty || planRevision!==record.revision) && <p>Preview is out of date.</p>}<p>Maximum {plan.calls} model calls</p>
        {plan.destinations.map(p=><div key={p.id}>{p.model} · {p.endpoint}</div>)}
        {plan.knowledge?.map((k,i)=><p key={i}>{k.label} · r{k.revision} · {k.sensitivity}</p>)}
        {plan.derived && <p>Model output may be forwarded to another model.</p>}
        {plan.sources.map(s=><details key={s.nodeId}><summary>{s.nodeId}</summary><pre>{s.text}</pre></details>)}</> :
        <p>Preview unavailable. Check the workspace status for details.</p>}
      <button onClick={()=>void preview()}>Refresh preview</button>
    </SurfaceDialog>}
    {clearOpen && <ClearExecutionData workflowId={initial.id} onClose={()=>setClearOpen(false)} onCleared={()=>{
      executionEpoch.current++;
      setRun(undefined);setRuns([]);setEvents([]);setExecution(undefined);setPins({});
      setPlan(undefined);setPlanRevision(undefined);setActiveWaiting(undefined);
      setFocusId(undefined);setFocusTarget(undefined);setHistoryOpen(false);setClearOpen(false);
      setNotice('Execution data cleared. Workflow and prompts preserved.');
    }}/>}
    {exportDialog && <div className="modal-backdrop"><section className="dialog" role="dialog" aria-label="Export workflow">
      <h2>Export workflow</h2><p>The JSON includes your embedded text and instructions, including any documents marked private. Review them before sharing. Provider credentials and bindings, pins and run history are excluded. Knowledge sources export references only.</p>
      {privateDocuments>0 && <p className="status-error">{privateDocuments} embedded private document{privateDocuments===1?' is':'s are'} included.</p>}
      <details><summary>Preview JSON</summary><pre>{JSON.stringify({...graph,viewport:viewport.current},null,2)}</pre></details>
      <div className="actions"><button onClick={()=>setExportDialog(false)}>Cancel</button><button className="primary" onClick={exportGraph}>Download JSON</button></div>
    </section></div>}
    {focusId && (()=>{const n=graph.nodes.find(n=>n.id===focusId);const m=n && manifest(n.type,n.version);
      return n && m ? <NodeFocus key={n.id} initialTarget={focusTarget} node={n} manifest={m} graph={graph} run={run} runs={runs} providers={providers} bindings={bindings}
        rename={(id,label)=>edit(g=>({...g,nodes:g.nodes.map(x=>x.id===id?{...x,label}:x)}))}
        update={update} selectProvider={selectProvider} exposeParameters={exposeParameters} respond={respond} pending={pending} readOnly={monitor}
        conversationSession={conversationSessions[n.id]} selectConversationSession={selectConversationSession} activeRunId={activeRun?.id}
        openChat={onOpenChat} openSideChat={onSideChat} onChatRenamed={onChatRenamed} sideMode={sideMode} sideSubject={sideSubject} chatRefresh={chatRequest} chatKey={initial.id} chatOnly={!!chatRequest && n.id==='viewer'} selectChatProvider={selectChatProvider} sendConversation={sendConversation} openModels={()=>preferences.open('models',graph.budget)}
        newChat={onNewChat} openChatSource={onChatSource} conversationTarget={conversationTarget} conversationName={initial.definition.name}
        liveReasoning={liveReasoning}
        locate={id=>{setFocusId(undefined);navigateNode(id);}}
        onClose={()=>{setFocusId(undefined);if(n.id==='viewer' && chatRequest) onChatClosed(initial.id);}} start={scope=>{setFocusId(undefined);void start(scope);}}
        startWorkflow={()=>void start()} stopWorkflow={()=>void stop()} canStartWorkflow={!busy && !activeRun && !probing}
        canStopWorkflow={activeRun?.workflowId===initial.id}
        canRun={!busy && !activeRun && !probing && !dependsOnLoop(graph,n.id)} loopRestricted={dependsOnLoop(graph,n.id)}/> : null;})()}
    {descriptionEditor && <DescriptionEditor graph={graph} onClose={()=>setDescriptionEditor(false)}
      onSave={description=>{edit(g=>({...g,description}));setDescriptionEditor(false);}}/>}
    {transferPlan && <SurfaceDialog title={transferPlan.webOperations?.length?"Authorize research access":"Authorize private context transfer"} onClose={()=>decideTransfer(false)}>
      {transferPlan.webOperations?.length ? <><p>This run can send queries to the listed search endpoint and request public HTTPS pages. Maximum 5 searches and 20 page requests per run. Private inputs cannot be searched.</p>
        {transferPlan.webOperations.map((op,i)=><p key={i}>{op}</p>)}</> : null}
      {transferPlan.requiresPrivateTransfer && <p>This run may send private context to the following external destinations. Review the sources and destinations before authorizing.</p>}
      <h3>Private sources</h3>
      {(transferPlan.privateSources ?? []).map((label,i)=><p key={i}>{label}</p>)}
      <h3>Provider destinations</h3>
      {transferPlan.destinations.map(p=><p key={p.id}>{p.model} · {p.endpoint}</p>)}
      <footer><button onClick={()=>decideTransfer(false)}>Cancel run</button><button className="primary" onClick={()=>decideTransfer(true)}>Authorize and run</button></footer>
    </SurfaceDialog>}
    {promptDialog && <PromptLibraryDialog initial={promptDialog.nodeId ? String(graph.nodes.find(n=>n.id===promptDialog.nodeId)?.config.text ?? '') : undefined}
      onClose={()=>setPromptDialog(undefined)} onLoad={promptDialog.nodeId ? text=>{update(promptDialog.nodeId!,{text});setPromptDialog(undefined);} : undefined}/>}
    {(saveState==='failed' || saveState==='conflict') && <div className="save-error" role="alert">
      <strong>{saveState==='conflict' ? 'Revision conflict' : 'Save failed'}</strong> · {saveError}
      {saveState==='conflict' ? <>
        <button onClick={()=>void resolveConflict(true)}>Keep local edits</button>
        <button onClick={()=>void resolveConflict(false)}>Reload server version</button>
      </> : <button onClick={()=>void flush(true)}>Retry save</button>}
    </div>}
  </div></HumanDraftProvider>;
}

export { Workspace } from './workspace.tsx';

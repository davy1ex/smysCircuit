import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, Background, BackgroundVariant, Controls, useReactFlow, useViewport } from '@xyflow/react';
import type { Connection, Edge, NodeChange, EdgeChange, NodeTypes } from '@xyflow/react';
import { compatibleTypes,manifestForNode } from '@circuits/contracts';
import type { DataTypeDescriptor, Manifest, Provider, WorkflowRecord, Run, RunPlan, RunEvent, RunScope, HumanAction, Interaction } from '@circuits/contracts';
import {HumanDraftProvider,HumanInteraction} from '../../entities/human-interaction/index.tsx';
import {ExposureEditor,OperatorDock} from '../../features/operator-workspace/index.tsx';
import { CircuitCard, NodeControls, defaultNodeWidth, nodeDimensions } from '../../features/circuit-node/index.tsx';
import type { CircuitFlowNode } from '../../features/circuit-node/index.tsx';
import { FrameCard, createFrame, fitFrame, moveFrames, setMembers, groupSummary } from '../../features/group-frames/index.ts';
import type { FrameFlowNode } from '../../features/group-frames/index.ts';
import type { GroupFrame } from '@circuits/contracts';
import type { EditorProps } from './workspace.tsx';
import { copyFragment, parseFragment, pasteFragment } from '../../features/graph-clipboard/index.ts';
import { useWorkflowPersistence } from '../../features/workflow-persistence/index.ts';
import { PromptLibraryDialog } from '../../features/prompt-library/index.tsx';
import { ProvidersDialog } from '../../features/providers/index.tsx';
import { api, ApiError, message } from '../../shared/api.ts';
import { MonitorMetrics } from '../../features/monitor/index.tsx';
import { ExecutionConsole } from '../../features/execution-console/index.tsx';
import { Icon } from '../../shared/icons.tsx';
import { applyExecutionEvent, deliveryForEdge, executionView } from '../../shared/execution-view/index.ts';
import type { ExecutionView } from '../../shared/execution-view/index.ts';
import { SignalWire } from '../../features/signal-wire/index.tsx';
import {NodeFocus} from '../../features/node-focus/index.tsx';
import type {FocusTarget} from '../../shared/focus-target.ts';
import type { SignalEdge } from '../../features/signal-wire/index.tsx';

type BenchFlowNode=CircuitFlowNode|FrameFlowNode;
const nodeTypes: NodeTypes = { circuit:CircuitCard, frame:FrameCard };
const edgeTypes = { signal:SignalWire };
const terminal = (r?: Run) => !!r && !['queued','running','waiting_for_human'].includes(r.status);
const reconcileRun = (runs:Run[],run:Run) => runs.some(r=>r.id===run.id)
  ? runs.map(r=>r.id===run.id ? run : r) : [run,...runs];
const id = () => crypto.randomUUID();

export function Bench({initial,active,activeRun,probing,onSaved,onOpen,onNew,onRunStarted,onRunFinished,onStatus,tabBar,clipboard,editorRef,dock,onDock,monitor,onMonitor}:EditorProps) {
  const flow = useReactFlow();
  const {zoom} = useViewport();
  const canvas = useRef<HTMLDivElement>(null);
  const benchRef=useRef<HTMLDivElement>(null);
  const [fullscreen,setFullscreen]=useState(false);
  const [monitorFeed,setMonitorFeed]=useState(false);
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

  const [catalog,setCatalog] = useState<Manifest[]>([]);
  const [types,setTypes]=useState<DataTypeDescriptor[]>([]);
  const [providers,setProviders] = useState<Provider[]>([]);
  const [selected,setSelected] = useState<string>();
  const [focusId,setFocusId]=useState<string>();
  const [focusTarget,setFocusTarget]=useState<FocusTarget>();
  const openFocus=useCallback((id:string,target?:FocusTarget)=>{setFocusTarget(target);setFocusId(id);},[]);
  useEffect(()=>{if(!active) setFocusId(undefined);},[active]);
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const [selectedGroups,setSelectedGroups]=useState<string[]>([]);
  const [groupEditor,setGroupEditor]=useState(false);
  const dragStart=useRef<import('@circuits/contracts').Workflow | undefined>(undefined);
  const selectingBox=useRef(false);
  const pasteCount=useRef(0);
  const pasteEvents=useRef(0);
  const [edgeSelected,setEdgeSelected] = useState<string>();
  const [library,setLibrary] = useState(false);
  const [inspector,setInspector] = useState(false);
  const [tab,setTab] = useState('Inputs');
  const [search,setSearch] = useState('');
  const [settings,setSettings] = useState(false);
  const [promptDialog,setPromptDialog]=useState<{nodeId?:string}>();
  const [exportDialog,setExportDialog]=useState(false);
  const [pins,setPins]=useState<Record<string,string>>({});
  const importFile=useRef<HTMLInputElement>(null);
  const [plan,setPlan] = useState<RunPlan>();
  const [planRevision,setPlanRevision] = useState<number>();
  const [run,setRun] = useState<Run>();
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
  const [busy,setBusy] = useState(false);
  const [consoleOpen,setConsoleOpen] = useState(false);
  const [consoleHeight,setConsoleHeight]=useState(220);
  const dockRef=useRef<HTMLDivElement>(null);
  const resizeStart=useRef<{y:number;height:number} | undefined>(undefined);
  const clampConsole=(height:number)=>Math.max(130,Math.min(height,window.innerHeight*0.65));
  const [pendingPort,setPendingPort] = useState<{node:string;port:string}>();
  const [palette,setPalette] = useState<{x:number;y:number;left:number;top:number}>();
  const [newKey,setNewKey] = useState(0);
  const openRequest = useRef(0);
  const persistence=useWorkflowPersistence(onSaved);
  const {record,graph,bindings,dirty,state:saveState,error:saveError,graphRef,viewport,edit,editBindings,changed,load,flush,hold,resume,keepLocal,markConflict}=persistence;
  useEffect(()=>{onStatus(initial.id,saveState);},[initial.id,onStatus,saveState]);
  const launchLock=useRef(false);
  const manifest = useCallback((type:string,version:string)=>catalog.find(m=>m.typeId===type && m.version===version),[catalog]);
  const loadProviders = useCallback(async()=>setProviders(await api<Provider[]>('/providers')),[]);
  const loadRuns = useCallback(async(workflowId:string)=>setRuns(await api<Run[]>('/workflows/'+workflowId+'/runs')),[]);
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
      setSelected(undefined); setEdgeSelected(undefined); setNewKey(k=>k+1);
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
    if(active) void loadProviders().catch(e=>setNotice(message(e)));
  },[active,loadProviders]);
  useEffect(()=>{
    if (!run?.id) {setExecution(undefined);return;}
    setExecution(executionView(run));
    setEvents([]);
    // Keep the selected snapshot independent of the live subscription.
  },[run?.id]);
  const observedRunId=activeRun?.workflowId===initial.id ? activeRun.id : run?.id;
  useEffect(()=>{
    if(!observedRunId) return;
    const runId=observedRunId;
    let last=0, alive=true, timer:ReturnType<typeof setTimeout>|undefined;
    const stream = new EventSource('/api/runs/'+runId+'/events');
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(()=>{
        timer = undefined;
        void api<Run>('/runs/'+runId).then(r=>{if(alive) {
          if(terminal(r)) onRunFinished(r);
          setRun(current=>current?.id===runId ? r : current);
          setRuns(old=>reconcileRun(old,r));
        }}).catch(e=>{if(alive) setNotice(message(e));});
      },60);
    };
    stream.onmessage = e => {
      if(!alive) return;
      const ev = JSON.parse(e.data) as RunEvent;
      if (ev.seq <= last) return;
      last = ev.seq;
      if(viewedRun.current===runId) setEvents(old=>[...old,ev].slice(-2000));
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
  const inspect = useCallback((nodeId:string)=>{setSelected(nodeId);setSelectedIds([nodeId]);setEdgeSelected(undefined);if(monitor) onDock(initial.id,{open:true,mode:'node',maximized:false}); else setInspector(true);
    if(dock.open && !monitor) onDock(initial.id,{mode:'node'});},[dock.open,onDock,initial.id,monitor]);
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
    if(pending && lastPending.current!==pending.id) {lastPending.current=pending.id;onDock(initial.id,{open:true,maximized:false});}
    if(!pending) lastPending.current=undefined;
  },[pending?.id,initial.id,onDock]);
  const dockResize=useRef<{x:number;width:number}|undefined>(undefined);
  const clampDock=(width:number)=>Math.round(Math.max(280,Math.min(width,Math.max(280,window.innerWidth*0.65),760)));
  const controls = useMemo(()=>({update,resize,inspect,focus:openFocus,providers,bindings,selectProvider,portAction,ordered,reorder,respond,promptLibrary:(nodeId:string)=>setPromptDialog({nodeId}),configs:Object.fromEntries((graph?.nodes ?? []).map(n=>[n.id,n.config]))}),[update,resize,inspect,openFocus,providers,bindings,selectProvider,portAction,graph,ordered,reorder,respond]);
  const resizeFrame=useCallback((frameId:string,position:{x:number;y:number},size:{width:number;height:number})=>{
    edit(g=>({...g,groups:g.groups?.map(f=>f.id===frameId ? {...f,position,size}:f)}));
  },[edit]);
  const nodes: CircuitFlowNode[] = useMemo(()=>graph?.nodes.flatMap(n=>{
    const base=manifest(n.type,n.version) ?? {
      typeId:n.type,version:n.version,label:'Unresolved · '+n.label,category:'Unresolved',
      description:'Unsupported component',inputs:[],outputs:[],defaults:{},fields:[],capabilities:[],behavior:'pure' as const,configSchema:{}
    };
    const m=manifestForNode(base,n);
    const currentAttempt=run?.attempts.find(a=>a.nodeId===n.id);
    const earlier=!!run?.scope && run.scope.mode!=='workflow' && !currentAttempt;
    const a=currentAttempt ?? (earlier ? runs.filter(r=>r.id!==run?.id).flatMap(r=>r.attempts).find(a=>a.nodeId===n.id && a.status==='succeeded') : undefined);
    const incoming=graph.edges.find(e=>e.enabled && e.target===n.id && e.targetPort==='text');
    const upstream=incoming ? run?.attempts.find(a=>a.nodeId===incoming.source) : undefined;
    return [{id:n.id,type:'circuit' as const,position:n.position,zIndex:2,selected:selectedIds.includes(n.id),dragHandle:'.node-header',
      style:nodeDimensions(m,n.size),
      data:{node:n,manifest:m,readOnly:monitor,attempt:a,canRespond:!dock.open && !!pending && pending.nodeId===n.id && a?.interaction?.id===pending.id && a?.component?.type===n.type && a?.component?.version===n.version,pinned:!!pins[n.id],earlier,
        executionStatus:execution?.runId===run?.id ? execution?.nodes[n.id] : currentAttempt?.status,
        stale:!!currentAttempt && (dirty || run?.revision!==record?.revision),
        connectedOutputs:graph.edges.filter(e=>e.enabled && e.source===n.id).map(e=>e.sourcePort),
        connected:Object.fromEntries(graph.edges.filter(e=>e.enabled && e.target===n.id).map(e=>[e.targetPort,(graph.nodes.find(s=>s.id===e.source)?.label ?? e.source)+' / '+e.sourcePort])),
        preview:upstream?.status==='running' ? upstream.partial : undefined}}];
  }) ?? [],[graph,manifest,run,selected,selectedIds,pins,runs,execution,dirty,record?.revision,pending,dock.open,monitor]);
  const frames:FrameFlowNode[] = useMemo(()=>(graph?.groups ?? []).map(f=>({
    id:f.id,type:'frame',position:f.position,selected:selectedGroups.includes(f.id),dragHandle:'.group-header',
    style:{width:f.size.width,height:f.size.height},zIndex:1,
    data:{frame:f,readOnly:monitor,summary:groupSummary(f,run),resize:resizeFrame}
  })),[graph,selectedGroups,run,resizeFrame,monitor]);
  const edges: SignalEdge[] = useMemo(()=>graph?.edges.map(e=>({id:e.id,source:e.source,target:e.target,sourceHandle:e.sourcePort,targetHandle:e.targetPort,
    selected:edgeSelected===e.id, type:'signal' as const,
    data:{signalType:(()=>{const n=graph.nodes.find(n=>n.id===e.source);return n && manifest(n.type,n.version)?.outputs.find(p=>p.id===e.sourcePort)?.type;})(),
      delivery:deliveryForEdge(execution,run?.id,e)},
    className:e.enabled ? 'wire' : 'wire disabled'})) ?? [],[graph,edgeSelected,run,execution,manifest]);
  function onNodesChange(changes: NodeChange<BenchFlowNode>[]) {
    for (const c of changes) {
      if(c.type==='select' && selectingBox.current) {
        if(graphRef.current?.groups?.some(g=>g.id===c.id)) setSelectedGroups(old=>c.selected ? [...new Set([...old,c.id])] : old.filter(id=>id!==c.id));
        else setSelectedIds(old=>c.selected ? [...new Set([...old,c.id])] : old.filter(id=>id!==c.id));
        if(c.selected) {if(!graphRef.current?.groups?.some(g=>g.id===c.id)) setSelected(c.id);setEdgeSelected(undefined);}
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
  const renderedNodes = useMemo<BenchFlowNode[]>(()=>{
    const positions={...dragPositions};
    const start=dragStart.current;
    if(start) for(const f of start.groups ?? []) {
      const p=dragPositions[f.id];if(!p) continue;
      for(const n of start.nodes.filter(n=>f.members.includes(n.id)))
        positions[n.id]={x:n.position.x+p.x-f.position.x,y:n.position.y+p.y-f.position.y};
    }
    return [...frames,...nodes].map(n=>({...n,style:resizePreview[n.id] ?? n.style,
      measured:measured[n.id],position:positions[n.id] ?? n.position}));
  },[frames,nodes,dragPositions,measured,resizePreview]);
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
  function addNode(m:Manifest, at?:{x:number;y:number}) {
    const rect=canvas.current?.getBoundingClientRect();
    let position=at ?? flow.screenToFlowPosition({x:(rect?.left ?? 0)+(rect?.width ?? 600)/2-100,y:(rect?.top ?? 0)+100});
    if (!at) {
      for(let i=0;i<100 && graph?.nodes.some(n=>Math.abs(n.position.x-position.x)<280 && Math.abs(n.position.y-position.y)<350);i++)
        position={x:position.x+300,y:position.y+25};
    }
    setPalette(undefined);
    const nodeId=id();
    edit(g=>({...g,nodes:[...g.nodes,{id:nodeId,type:m.typeId,version:m.version,label:m.label,position,config:m.typeId==='core.context' ? {documents:[{sourceId:nodeId+'-1',label:'Text 1',text:'',sensitivity:'normal'}]} : structuredClone(m.defaults)}]}));
    setSelected(nodeId);setSelectedIds([nodeId]);setEdgeSelected(undefined);
  }
  async function start(scope?:RunScope) {
    if(launchLock.current || activeRun || probing || (run && !terminal(run))) return;
    launchLock.current=true;hold();setBusy(true);setNotice('');
    try {
      const saved=await flush(true);
      if(!saved) return;
      const p=await api<RunPlan>('/workflows/'+saved.id+'/plan','POST',{revision:saved.revision,...(scope?{scope}:{})});
      setPlan(p);setPlanRevision(saved.revision);
      if(p.requiresPrivateTransfer && !window.confirm('Send private context to these external provider destinations for this run?\n'+p.destinations.map(d=>d.endpoint).join('\n'))) return;
      const r=await api<Run>('/workflows/'+saved.id+'/runs','POST',{planHash:p.hash,approved:true,maxCalls:p.calls,mode:'configured',revision:saved.revision,
        ...(p.requiresPrivateTransfer?{privateTransferApproved:true}:{}),...(scope?{scope}:{})});
      setRun(r);onRunStarted(r);if(!dock.open) setConsoleOpen(true);void loadRuns(saved.id);
    } catch(e) {if(e instanceof ApiError && e.code==='WORKFLOW_STALE') markConflict(message(e));else setNotice(message(e));}
    finally {launchLock.current=false;setBusy(false);resume();}
  }
  async function pinNode(nodeId:string,runId?:string) {
    if(!record) return;
    try {setPins(await api<Record<string,string>>('/workflows/'+record.id+'/pins/'+nodeId,'PUT',runId?{runId}:{}));}
    catch(e) {setNotice(message(e));}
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
    try {
      const stopped=await api<Run>('/runs/'+activeRun.id+'/cancel','POST',{});
      setRun(current=>current?.id===stopped.id ? stopped : current);
      if(terminal(stopped)) onRunFinished(stopped);else onRunStarted(stopped);
    } catch(e) {setNotice(message(e));}
  }
  function removeSelected() {
    if(edgeSelected) {
      if(window.confirm('Delete selected wire?')) {edit(g=>({...g,edges:g.edges.filter(e=>e.id!==edgeSelected)}));setEdgeSelected(undefined);}
    } else if(selectedGroups.length && !selectedIds.length) {
      ungroup();
    } else if(selected && window.confirm(selectedIds.length>1 ? 'Delete selected nodes and their wires?' : 'Delete selected node and its wires?')) {
      const ids=new Set(selectedIds.length ? selectedIds : [selected]);
      edit(g=>({...g,nodes:g.nodes.filter(n=>!ids.has(n.id)),edges:g.edges.filter(e=>!ids.has(e.source) && !ids.has(e.target)),
        groups:g.groups?.map(f=>({...f,members:f.members.filter(id=>!ids.has(id))}))}));setSelected(undefined);setSelectedIds([]);setInspector(false);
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
      if(!active) return;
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
      if(e.key==='Escape') {setSettings(false);setPromptDialog(undefined);setExportDialog(false);setPalette(undefined);setPendingPort(undefined);return;}
      if((e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
      if(e.key==='/') {e.preventDefault();setLibrary(true);setTimeout(()=>document.querySelector<HTMLInputElement>('[aria-label="Search components"]')?.focus(),0);return;}
      if(e.key.toLowerCase()==='t' && edgeSelected) {e.preventDefault();if(!e.repeat) toggleEdge();return;}
      if((e.key==='Delete' || e.key==='Backspace') && (selected || edgeSelected || selectedGroups.length)) {e.preventDefault();removeSelected();}
    };
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  });
  const privateDocuments=(graph?.nodes ?? []).filter(n=>n.type==='core.context').flatMap(n=>Array.isArray(n.config.documents)?n.config.documents:[])
    .filter(d=>d && typeof d==='object' && d.sensitivity==='private').length;
  const selectedNode=graph?.nodes.find(n=>n.id===selected);
  const selectedFrame=graph?.groups?.find(f=>f.id===selectedGroups[0]);
  const attempt=run?.attempts.find(a=>a.nodeId===selected);
  const stale=!!run && (dirty || run.revision!==record?.revision);
  const selectedEdge=graph?.edges.find(e=>e.id===edgeSelected);
  function focusEventNode(nodeId:string) {
    if(!graph?.nodes.some(n=>n.id===nodeId)) return;
    setSelected(nodeId);setSelectedIds([nodeId]);setEdgeSelected(undefined);
    void flow.fitView({nodes:[{id:nodeId}],padding:0.6,maxZoom:1.15,
      duration:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250});
  }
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
      edit(current=>({...current,nodes:[...current.nodes,...result.nodes],edges:[...current.edges,...result.edges],bindings:[...current.bindings,...result.bindings],groups:[...(current.groups ?? []),...result.groups]}));
      setSelectedIds(result.groups.length ? [] : result.nodes.map(n=>n.id));setSelected(result.groups.length ? undefined : result.nodes[0]?.id);
      setSelectedGroups(result.groups.map(g=>g.id));setEdgeSelected(undefined);
      setNotice(result.unbound ? 'Pasted. Choose local providers for the copied nodes.' : 'Pasted nodes.');
    } catch(e) {setNotice(message(e));}
  }
  useEffect(()=>{
    if(!active || monitor) return;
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
    <header className="topbar">
      <span className="brand-icon" role="img" aria-label="Thinking Circuits"><Icon name="scope" size={27}/></span>
      {!monitor && <button className="new-circuit" onClick={onNew} title="New circuit"><Icon name="plus" size={15}/> New</button>}
      <div className="toolbar-spacer" />
      <button aria-pressed={monitor} onClick={()=>{
        if(monitor && document.fullscreenElement===benchRef.current) void document.exitFullscreen().catch(()=>{});
        onMonitor(initial.id,!monitor);setPalette(undefined);setLibrary(false);setInspector(false);setConsoleOpen(false);
        setGroupEditor(false);setPendingPort(undefined);setPromptDialog(undefined);setExportDialog(false);setSettings(false);
      }}>{monitor?'Exit Monitor Mode':'Monitor Mode'}</button>
      {monitor && <button onClick={()=>void toggleFullscreen()}>{fullscreen?'Exit fullscreen':'Fullscreen'}</button>}
      <span className="local-badge"><i /> LOCAL</span>
      <button className="toolbar-action save-indicator" data-state={saveState} title={saveError || 'Save workflow (Cmd/Ctrl+S)'} onClick={()=>void flush(true)} aria-live="polite">
        <Icon name="save" size={16}/> {saveState==='saving' ? 'Saving' : saveState==='failed' || saveState==='conflict' ? 'Save failed' : saveState==='pending' ? 'Saving' : 'Saved'}
      </button>
      <button className="primary" title={activeRun?.status==='waiting_for_human' ? 'A run is waiting for human input' : activeRun ? 'One execution is already active' : probing ? 'Provider probe is active' : 'Run workflow (Cmd/Ctrl+Enter)'} onClick={()=>void start()} disabled={busy || !!activeRun || probing || (!!run && !terminal(run))}><Icon name="play" size={16}/> Run</button>
      <button className="stop" onClick={()=>void stop()} disabled={activeRun?.workflowId!==initial.id}><Icon name="stop" size={16}/> Stop</button>
      {!monitor && <>
      <button className="toolbar-action" onClick={()=>setPromptDialog({})}>Prompts</button>
      <button className="toolbar-action" onClick={()=>importFile.current?.click()}>Import</button>
      <input hidden ref={importFile} type="file" accept=".json,application/json" onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';
        if(file) void file.text().then(text=>{if(file.size>1048576) throw new Error('Workflow exceeds 1 MiB');return importGraph(JSON.parse(text));}).catch(err=>setNotice(message(err)));
      }}/>
      <button className="toolbar-action" onClick={()=>setExportDialog(true)}>Export</button>
      <button className="toolbar-action" onClick={()=>setSettings(true)}><Icon name="settings" size={16}/> Providers</button></>}
    </header>
    {tabBar}
    <div className="workspace">
      <div className="editor-workspace">
        {!monitor && <nav className="tool-rail" aria-label="Workbench tools">
          <button title="Component library" aria-label="Components" className={library?'rail-active':''} onClick={()=>setLibrary(!library)}><Icon name="layers"/></button>
          <span className="rail-divider"/>
          <button title="Node inspector" aria-label="Toggle node inspector" className={inspector?'rail-active':''} onClick={()=>setInspector(!inspector)}><Icon name="inspect"/></button>
          <button title="Operator dock" aria-label="Toggle operator dock" aria-pressed={dock.open} className={dock.open?'rail-active':''} onClick={()=>onDock(initial.id,{open:!dock.open,maximized:false})}>
            <Icon name="panel"/>{pending && <i className="rail-pending"/>}</button>
          <button title="Execution console" aria-label="Toggle execution console" className={consoleOpen?'rail-active':''} onClick={()=>setConsoleOpen(!consoleOpen)}><Icon name="terminal"/></button>
        </nav>}
      {library && !monitor && <aside className="library floating-panel">
        <div className="side-heading"><span className="eyebrow">Component library</span><button aria-label="Collapse library" onClick={()=>setLibrary(false)}>‹</button></div>
        <input aria-label="Search components" placeholder="Search nodes…" value={search} onChange={e=>setSearch(e.target.value)} />
        {'group frame'.includes(search.toLowerCase()) && <button className="library-item" onClick={emptyGroup}>＋ Group Frame</button>}
        {[...new Set(catalog.map(m=>m.category))].map(category=>{
          const list=catalog.filter(m=>m.category===category && (m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase()));
          return list.length ? <section key={category}><h3>{category}</h3>{list.map(m=><button className="library-item" key={m.typeId+m.version} onClick={()=>addNode(m)}><span className="library-mark"><Icon name={m.capabilities.includes('llm')?'model':m.renderer?'viewer':'source'} size={17}/></span><span>{m.label}<small>{m.typeId}</small></span></button>)}</section>:null;
        })}
        <div className="library-note">Add a component, then connect its typed ports.</div>
      </aside>}
      <div className="canvas" ref={canvas} onClickCapture={e=>{if((e.target as HTMLElement).closest('.react-flow__controls')) userViewChange.current=true;}}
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
          if(dock.open && next.length===1) onDock(initial.id,{mode:'node'});
        }}>

        {pending && !dock.open && !graph.nodes.some(n=>n.id===pending.nodeId && run?.attempts.some(a=>a.nodeId===n.id &&
          a.interaction?.id===pending.id && a.component?.type===n.type && a.component?.version===n.version)) &&
          <div className="pending-fallback"><p>Waiting in the saved execution snapshot</p>
            <HumanInteraction key={pending.id} interaction={pending} onAction={a=>respond(pending,a)}/></div>}
        {monitor && <div className="monitor-status">
          <strong>{graph.name}</strong><span>{run?.status.replaceAll('_',' ') ?? 'Ready'}</span>
          <MonitorMetrics run={run} catalog={catalog} nodeCount={graph.nodes.length}/>
          <button onClick={()=>onDock(initial.id,{open:!dock.open,maximized:false})}>Operator dock</button>
          {pending && <button onClick={()=>onDock(initial.id,{open:true,mode:'operate',maximized:false})}>Human input required</button>}
          <button aria-pressed={monitorFeed} onClick={()=>setMonitorFeed(v=>!v)}>Events</button>
          {fullscreenError && <span role="status">{fullscreenError}</span>}
        </div>}
        {monitor && monitorFeed && <div className="monitor-feed"><ExecutionConsole events={events} run={run}
          names={Object.fromEntries(graph.nodes.map(n=>[n.id,n.label]))} onFocus={focusEventNode}/></div>}
        <NodeControls.Provider value={controls}>
          <ReactFlow<BenchFlowNode> nodesDraggable={!monitor} nodesConnectable={!monitor} selectionOnDrag={!monitor} key={newKey} nodes={renderedNodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={handleNodes}
            multiSelectionKeyCode={['Meta','Control']}
            onEdgesChange={(changes:EdgeChange[])=>{for(const c of changes) if(c.type==='select' && c.selected) {setEdgeSelected(c.id);setSelected(undefined);}}}
            onConnect={connect} isValidConnection={valid} onPaneClick={()=>{setSelected(undefined);setSelectedIds([]);setSelectedGroups([]);setGroupEditor(false);setEdgeSelected(undefined);}}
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
              if(n.type==='frame') {
                if(monitor) return;
                setSelectedGroups(old=>e.shiftKey || e.metaKey || e.ctrlKey ? old.includes(n.id) ? old.filter(id=>id!==n.id) : [...old,n.id] : [n.id]);
                if(!(e.shiftKey || e.metaKey || e.ctrlKey)) {setSelected(undefined);setSelectedIds([]);}
                setEdgeSelected(undefined);return;
              }
              const next=e.shiftKey || e.metaKey || e.ctrlKey
                ? selectedIds.includes(n.id) ? selectedIds.filter(id=>id!==n.id) : [...selectedIds,n.id]
                : [n.id];
              setSelectedIds(next);setSelected(next.at(-1));
              if(!(e.shiftKey || e.metaKey || e.ctrlKey)) setSelectedGroups([]);
              if(next.length===1 && (dock.open || (!monitor && run?.attempts.some(a=>a.nodeId===n.id && (a.outputs || a.partial!==undefined || a.status==='succeeded')))))
                onDock(initial.id,{open:true,mode:'node',maximized:false});
              setEdgeSelected(undefined);
            }} onEdgeClick={(_,e)=>{setEdgeSelected(e.id);setSelected(undefined);setSelectedIds([]);setSelectedGroups([]);}}
            onNodeDoubleClick={(_,n)=>{if(n.type==='frame' && !monitor) setGroupEditor(true);}}
            onMoveStart={(event,v)=>{moveStart.current=event || userViewChange.current ? v : undefined;}}
            onMoveEnd={(event,v)=>{
              const start=moveStart.current;moveStart.current=undefined;userViewChange.current=false;
              if((event || start) && start && (Math.abs(v.x-start.x)>0.01 || Math.abs(v.y-start.y)>0.01 || Math.abs(v.zoom-start.zoom)>0.0001)) {
                viewport.current=v;changed();
              }
            }}
            defaultViewport={graph.viewport} fitView={graph.viewport.x===0 && graph.viewport.y===0 && graph.nodes.length>0}
            fitViewOptions={{padding:0.15,maxZoom:1.15}} minZoom={0.2} maxZoom={2} deleteKeyCode={null}
            onDoubleClick={e=>{if(!monitor && (e.target as HTMLElement).classList.contains('react-flow__pane')) {
              const rect=canvas.current!.getBoundingClientRect();
              const pos=flow.screenToFlowPosition({x:e.clientX,y:e.clientY});
              setPalette({...pos,left:Math.min(e.clientX-rect.left,rect.width-220),top:Math.min(e.clientY-rect.top,rect.height-220)});setSearch('');
            }}}
            zoomOnDoubleClick={false}>
            <Background variant={BackgroundVariant.Lines} gap={32} color="#202b31" />
            <Controls position="bottom-right" showInteractive={false} />
          </ReactFlow>
        </NodeControls.Provider>
        {!monitor && palette && <div className="canvas-palette" style={{left:palette.left,top:palette.top}}>
          <input autoFocus aria-label="Find component" placeholder="Find component…" value={search} onChange={e=>setSearch(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter') {const m=catalog.find(m=>(m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase()));if(m) addNode(m,{x:palette.x,y:palette.y});}}} />
          {catalog.filter(m=>(m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase())).map(m=><button key={m.typeId} onClick={()=>addNode(m,{x:palette.x,y:palette.y})}>{m.label}</button>)}
          <button onClick={emptyGroup}>Group Frame</button>
          <button onClick={()=>setPalette(undefined)}>Close</button>
        </div>}
        <div className="zoom-readout" aria-label="Canvas zoom">{Math.round(zoom*100)}%</div>
        {!monitor && clipboard.current && <button className="paste-tool" onClick={()=>pasteSelection()}>Paste nodes</button>}
        {!monitor && selectedNode && <div className="selection-tools group-selection-tools"><button onClick={groupSelection}>Group Selection</button>
          {!!graph.groups?.length && <select aria-label="Move selection to group" value="" onChange={e=>{
            const target=e.target.value;
            edit(g=>({...g,groups:setMembers(g.groups ?? [],target,[...(g.groups?.find(f=>f.id===target)?.members ?? []),...selectedIds])}));
          }}><option value="">Move to group…</option>{graph.groups.map(f=><option key={f.id} value={f.id}>{f.title}</option>)}</select>}
          {graph.groups?.some(f=>f.members.some(id=>selectedIds.includes(id))) && <button onClick={()=>edit(g=>({...g,groups:g.groups?.map(f=>({...f,members:f.members.filter(id=>!selectedIds.includes(id))}))}))}>Remove from group</button>}
        </div>}
        {!monitor && selectedFrame && <div className="selection-tools frame-tools">
          <button onClick={()=>setGroupEditor(!groupEditor)}>Group settings</button>
          <button onClick={()=>{const text=copySelection();if(text) void navigator.clipboard?.writeText(text).catch(()=>{});}}>Copy group</button>
          <button onClick={()=>{
            const text=copyFragment(graph,[],[selectedFrame.id]);
            clipboard.current={text,workflowId:initial.id};pasteCount.current=0;pasteSelection(text);
          }}>Duplicate group</button>
          <button onClick={()=>updateFrame(selectedFrame.id,fitFrame(graph.nodes.filter(n=>selectedFrame.members.includes(n.id)),selectedFrame.position,measured))}>Fit to Contents</button>
          <button onClick={ungroup}>Ungroup</button>
          {groupEditor && <div className="frame-settings">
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
        </div>}
        {!monitor && selectedNode && <div className="selection-tools node-tools"><button onClick={()=>{
          const text=copySelection();if(text) void navigator.clipboard?.writeText(text).catch(()=>{});
        }}>Copy {selectedIds.length>1 ? selectedIds.length+' nodes' : 'node'}</button><button onClick={()=>inspect(selectedNode.id)}>Inspect</button>
          <button disabled={busy || !!activeRun || probing || (!!run && !terminal(run))} onClick={()=>void start({mode:'node',nodeId:selectedNode.id,...(run?{runId:run.id}:{})})}>Run Node</button>
          <button disabled={busy || !!activeRun || probing || (!!run && !terminal(run))} onClick={()=>void start({mode:'upstream',nodeId:selectedNode.id})}>Run Upstream</button>
          {attempt?.status==='succeeded' && run && <button title={'Repeat inputs from run '+run.id.slice(0,8)+' with current settings'} onClick={()=>void start({mode:'replay',nodeId:selectedNode.id,runId:run.id})}>Rerun inputs</button>}
          {pins[selectedNode.id] ? <button onClick={()=>void pinNode(selectedNode.id)}>Unpin</button> :
            attempt?.status==='succeeded' && Object.keys(attempt.outputs ?? {}).length===1 && run &&
            <button onClick={()=>void pinNode(selectedNode.id,run.id)}>Pin Output</button>}<button onClick={()=>{
          const node={...structuredClone(selectedNode),id:id(),position:{x:selectedNode.position.x+40,y:selectedNode.position.y+60}};
          if(node.type==='core.context' && Array.isArray(node.config.documents))
            node.config.documents=node.config.documents.map(d=>({...d,sourceId:crypto.randomUUID()}));
          edit(g=>({...g,nodes:[...g.nodes,node]}));setSelected(node.id);setSelectedIds([node.id]);
        }}>Duplicate</button><button onClick={removeSelected}>Delete</button></div>}
        {!monitor && selectedEdge && <div className="selection-tools"><button onClick={toggleEdge}>{selectedEdge.enabled?'Disable':'Enable'} wire</button><button onClick={removeSelected}>Delete</button></div>}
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
        <OperatorDock openFocus={openFocus} readOnly={monitor} graph={graph} catalog={catalog} run={run} runs={runs} pending={pending} selected={selected}
          dock={dock} change={patch=>onDock(initial.id,patch)} stale={stale} historical={!!run && run.id!==runs[0]?.id}
          providers={providers} bindings={bindings} selectProvider={selectProvider}
          start={()=>void start()} stop={()=>void stop()} canRun={!busy && !activeRun && !probing && (!run || terminal(run))}
          canStop={activeRun?.workflowId===initial.id} probing={probing}
          selectRun={id=>{const r=runs.find(r=>r.id===id);if(r) setRun(r);}}
          update={update} respond={respond} locate={focusEventNode}
          evidence={nodeId=>{focusEventNode(nodeId);if(monitor) onDock(initial.id,{open:true,mode:'node',maximized:false}); else {setInspector(true);setTab('Raw');}}}/>
      </div>}
    </div>
    {!monitor && <div className="lower-bar">
      <button onClick={()=>setInspector(!inspector)}>{inspector?'▾':'▴'} Inspector</button>
      <button onClick={()=>setConsoleOpen(!consoleOpen)}>{consoleOpen?'▾':'▴'} Console</button>
      <span className="toolbar-spacer" />
      {activeRun?.workflowId===initial.id && activeRun.status==='waiting_for_human' && run?.id!==activeRun.id &&
        <button onClick={()=>void api<Run>('/runs/'+activeRun.id).then(setRun).catch(e=>setNotice(message(e)))}>Return to waiting run</button>}
      <span className="run-state">{run ? run.status + ' · ' + run.calls + ' calls' : 'No execution yet'}</span>
      <select aria-label="Run history" value={run?.id ?? ''} onChange={e=>{const r=runs.find(r=>r.id===e.target.value);if(r) setRun(r);}}>
        <option value="" disabled>Run history</option>{run && !runs.some(r=>r.id===run.id) && <option value={run.id}>{run.id.slice(0,8)}</option>}
        {runs.map(r=><option key={r.id} value={r.id}>{new Date(r.startedAt).toLocaleTimeString()} · {r.status}</option>)}
      </select>
    </div>}
    {!monitor && (inspector || consoleOpen) && <div ref={dockRef} className={'dock '+(consoleOpen?'console-open':'')} style={consoleOpen?{height:consoleHeight}:undefined}>
      {consoleOpen && <div className="dock-resize" role="separator" aria-label="Resize execution console" aria-orientation="horizontal"
        aria-valuemin={130} aria-valuemax={Math.round(window.innerHeight*0.65)} aria-valuenow={Math.round(consoleHeight)} tabIndex={0}
        onPointerDown={e=>{resizeStart.current={y:e.clientY,height:dockRef.current?.getBoundingClientRect().height ?? consoleHeight};e.currentTarget.setPointerCapture(e.pointerId);}}
        onPointerMove={e=>{if(resizeStart.current) setConsoleHeight(clampConsole(resizeStart.current.height+resizeStart.current.y-e.clientY));}}
        onPointerUp={e=>{resizeStart.current=undefined;e.currentTarget.releasePointerCapture(e.pointerId);}}
        onPointerCancel={()=>{resizeStart.current=undefined;}}
        onKeyDown={e=>{if(e.key==='ArrowUp' || e.key==='ArrowDown') {e.preventDefault();setConsoleHeight(h=>clampConsole(h+(e.key==='ArrowUp'?30:-30)));}}}/>}
      {inspector && <section className="inspector"><div className="dock-heading"><strong>{selectedNode?.label ?? 'Node inspector'}{selected && pins[selected] ? ' · Pinned '+pins[selected].slice(0,8) : ''}</strong><span>{stale?'STALE SNAPSHOT':''}</span></div>
        <div className="tabs">{['Settings','Inputs','Execution','Outputs','Raw','Circuit'].map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
        <div className="inspector-content">{tab==='Circuit' ? <div>
          <button onClick={()=>void preview()}>Preview circuit</button>
          {plan && <>{(dirty || planRevision!==record.revision) && <p>Preview is out of date.</p>}<p>Maximum {plan.calls} model calls</p>{plan.destinations.map(p=><div key={p.id}>{p.model} · {p.endpoint}</div>)}
            {plan.derived && <p>Model output may be forwarded to another model.</p>}
            {plan.sources.map(s=><details key={s.nodeId}><summary>{s.nodeId}</summary><pre>{s.text}</pre></details>)}</>}
        </div> : !selectedNode ? <div>
          <p>{graph.nodes.length} nodes · {graph.edges.length} wires{stale ? ' · Previous results stale' : ''}</p>
          <p>Select a node to inspect its recorded data.</p>
        </div> :
          tab==='Settings' ? <><h3>Operator controls</h3><ExposureEditor node={selectedNode} manifest={manifest(selectedNode.type,selectedNode.version)}
            onChange={node=>edit(g=>({...g,nodes:g.nodes.map(n=>n.id===node.id ? {...n,operator:node.operator} : n)}))}/>
          <pre>{JSON.stringify({config:selectedNode.config,inputs:manifest(selectedNode.type,selectedNode.version)?.inputs.map(p=>({
            port:p.id,mode:graph.edges.some(e=>e.enabled && e.target===selected && e.targetPort===p.id)?'Connected':'Unconnected'
          })),fields:manifest(selectedNode.type,selectedNode.version)?.fields.filter(f=>f.overriddenBy).map(f=>({
            field:f.key,mode:graph.edges.some(e=>e.enabled && e.target===selected && e.targetPort===f.overriddenBy)?'Connected':'Inline fallback'
          }))},null,2)}</pre></> :
          tab==='Inputs' ? <pre>{attempt ? JSON.stringify({sources:Object.fromEntries(Object.entries(attempt.inputs).map(([port,values])=>[port,values.map(v=>v.source ?? 'Local value')])),values:attempt.inputs,pinnedFrom:attempt.pinnedFrom},null,2) : 'No recorded inputs.'}</pre> :
          tab==='Outputs' ? <pre>{attempt?.outputs ? JSON.stringify(attempt.outputs,null,2) : 'No committed output.'}</pre> :
          tab==='Raw' ? <pre>{attempt ? JSON.stringify({generation:attempt.generation,request:attempt.request ?? 'No provider request recorded.',status:attempt.status,error:attempt.error,diagnostic:attempt.diagnostic},null,2) : 'No recorded execution.'}</pre> :
          <pre>{attempt ? JSON.stringify({status:attempt.status,provider:attempt.provider && {alias:attempt.provider.alias,model:attempt.provider.model,endpoint:attempt.provider.endpoint,runtimeLimits:attempt.provider.runtimeLimits},startedAt:attempt.startedAt,firstContentAt:attempt.firstContentAt,endedAt:attempt.endedAt,durationMs:attempt.startedAt && attempt.endedAt ? Date.parse(attempt.endedAt)-Date.parse(attempt.startedAt) : undefined,usage:attempt.usage ?? 'Unknown',partial:attempt.partial,pinnedFrom:attempt.pinnedFrom,error:attempt.error,diagnostic:attempt.diagnostic},null,2) : 'No recorded execution.'}</pre>}</div>
      </section>}
      {consoleOpen && <ExecutionConsole events={events} run={run}
        names={Object.fromEntries(graph.nodes.map(n=>[n.id,n.label]))} onFocus={focusEventNode}/>}
    </div>}
    {notice && <div className="toast" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss message">×</button></div>}
    {exportDialog && <div className="modal-backdrop"><section className="dialog" role="dialog" aria-label="Export workflow">
      <h2>Export workflow</h2><p>The JSON includes your embedded text and instructions, including any documents marked private. Review them before sharing. Provider credentials, local bindings, pins and run history are excluded.</p>
      {privateDocuments>0 && <p className="status-error">{privateDocuments} embedded private document{privateDocuments===1?' is':'s are'} included.</p>}
      <details><summary>Preview JSON</summary><pre>{JSON.stringify({...graph,viewport:viewport.current},null,2)}</pre></details>
      <div className="actions"><button onClick={()=>setExportDialog(false)}>Cancel</button><button className="primary" onClick={exportGraph}>Download JSON</button></div>
    </section></div>}
    {focusId && (()=>{const n=graph.nodes.find(n=>n.id===focusId);const m=n && manifest(n.type,n.version);
      return n && m ? <NodeFocus key={n.id} initialTarget={focusTarget} node={n} manifest={m} graph={graph} run={run} runs={runs} providers={providers} bindings={bindings}
        rename={(id,label)=>edit(g=>({...g,nodes:g.nodes.map(x=>x.id===id?{...x,label}:x)}))}
        update={update} selectProvider={selectProvider} exposeParameters={exposeParameters} respond={respond} pending={pending} readOnly={monitor}
        onClose={()=>setFocusId(undefined)} start={scope=>{setFocusId(undefined);void start(scope);}}
        canRun={!busy && !activeRun && !probing}/> : null;})()}
    {promptDialog && <PromptLibraryDialog initial={promptDialog.nodeId ? String(graph.nodes.find(n=>n.id===promptDialog.nodeId)?.config.text ?? '') : undefined}
      onClose={()=>setPromptDialog(undefined)} onLoad={promptDialog.nodeId ? text=>{update(promptDialog.nodeId!,{text});setPromptDialog(undefined);} : undefined}/>}
    {settings && <ProvidersDialog providers={providers} onClose={()=>setSettings(false)} onChange={loadProviders} />}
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

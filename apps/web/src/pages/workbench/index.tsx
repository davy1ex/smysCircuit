import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, useReactFlow, useViewport } from '@xyflow/react';
import type { Connection, Edge, NodeChange, EdgeChange, NodeTypes } from '@xyflow/react';
import { compatibleTypes } from '@circuits/contracts';
import type { DataTypeDescriptor, Manifest, Provider, Workflow, WorkflowRecord, Run, RunPlan, RunEvent, RunScope } from '@circuits/contracts';
import { CircuitCard, NodeControls, defaultNodeWidth } from '../../features/circuit-node/index.tsx';
import type { CircuitFlowNode } from '../../features/circuit-node/index.tsx';
import { useWorkflowPersistence } from '../../features/workflow-persistence/index.ts';
import { PromptLibraryDialog } from '../../features/prompt-library/index.tsx';
import { ProvidersDialog } from '../../features/providers/index.tsx';
import { api, ApiError, message } from '../../shared/api.ts';
import { ExecutionConsole } from '../../features/execution-console/index.tsx';
import { Icon } from '../../shared/icons.tsx';
import { applyExecutionEvent, deliveryForEdge, executionView } from '../../shared/execution-view/index.ts';
import type { ExecutionView } from '../../shared/execution-view/index.ts';
import { SignalWire } from '../../features/signal-wire/index.tsx';
import type { SignalEdge } from '../../features/signal-wire/index.tsx';

const nodeTypes: NodeTypes = { circuit:CircuitCard };
const edgeTypes = { signal:SignalWire };
const terminal = (r?: Run) => !!r && !['queued','running'].includes(r.status);
const id = () => crypto.randomUUID();

function Bench() {
  const flow = useReactFlow();
  const {zoom} = useViewport();
  const canvas = useRef<HTMLDivElement>(null);
  const [records,setRecords] = useState<WorkflowRecord[]>([]);
  const [catalog,setCatalog] = useState<Manifest[]>([]);
  const [types,setTypes]=useState<DataTypeDescriptor[]>([]);
  const [providers,setProviders] = useState<Provider[]>([]);
  const [selected,setSelected] = useState<string>();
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
  const [runs,setRuns] = useState<Run[]>([]);
  const [events,setEvents] = useState<RunEvent[]>([]);
  const [execution,setExecution] = useState<ExecutionView>();
  const moveStart=useRef<{x:number;y:number;zoom:number} | undefined>(undefined);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const [newDialog,setNewDialog] = useState(false);
  const [newName,setNewName] = useState('Untitled circuit');
  const [consoleOpen,setConsoleOpen] = useState(false);
  const [consoleHeight,setConsoleHeight]=useState(220);
  const dockRef=useRef<HTMLDivElement>(null);
  const resizeStart=useRef<{y:number;height:number} | undefined>(undefined);
  const clampConsole=(height:number)=>Math.max(130,Math.min(height,window.innerHeight*0.65));
  const [pendingPort,setPendingPort] = useState<{node:string;port:string}>();
  const [palette,setPalette] = useState<{x:number;y:number;left:number;top:number}>();
  const [newKey,setNewKey] = useState(0);
  const openRequest = useRef(0);
  const onSaved=useCallback((saved:WorkflowRecord)=>setRecords(old=>old.map(r=>r.id===saved.id?saved:r)),[]);
  const persistence=useWorkflowPersistence(onSaved);
  const {record,graph,bindings,dirty,state:saveState,error:saveError,graphRef,viewport,edit,editBindings,changed,load,flush,hold,resume,keepLocal,markConflict}=persistence;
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
    void Promise.all([api<WorkflowRecord[]>('/workflows'),api<Manifest[]>('/components'),api<Provider[]>('/providers'),api<DataTypeDescriptor[]>('/data-types')])
      .then(([rs,ms,ps,ts])=>{setRecords(rs);setCatalog(ms);setProviders(ps);setTypes(ts);if(rs[0]) openRecord(rs[0]);})
      .catch(e=>setNotice(message(e)));
    // Initial workspace load.
  },[]);
  useEffect(()=>{
    if (!run?.id) {setExecution(undefined);return;}
    const runId = run.id;
    setExecution(executionView(run));
    let last = 0, alive = true, timer: ReturnType<typeof setTimeout> | undefined;
    setEvents([]);
    const stream = new EventSource('/api/runs/'+runId+'/events');
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(()=>{
        timer = undefined;
        void api<Run>('/runs/'+runId).then(r=>{if(alive) {
          setRun(current=>current?.id===runId ? r : current);
          setRuns(old=>[r,...old.filter(x=>x.id!==r.id)]);
        }}).catch(e=>{if(alive) setNotice(message(e));});
      },60);
    };
    stream.onmessage = e => {
      if(!alive) return;
      const ev = JSON.parse(e.data) as RunEvent;
      if (ev.seq <= last) return;
      last = ev.seq; setEvents(old=>[...old,ev].slice(-2000));
      setExecution(current=>current ? applyExecutionEvent(current,runId,ev) : current);
      if (ev.type === 'run.terminal') { stream.close(); refresh(); }
      else if (!terminal(run)) refresh();
    };
    stream.onerror = () => { if (alive && terminal(run)) stream.close(); };
    return ()=>{alive=false;stream.close();if(timer) clearTimeout(timer);};
    // Subscribe once per run; terminal state is reconciled from the server.
  },[run?.id]);
  const update = useCallback((nodeId:string,config:Record<string,unknown>)=>{
    edit(g=>({...g,nodes:g.nodes.map(n=>n.id===nodeId ? {...n,config:{...n.config,...config}}:n)}));
  },[edit]);
  const inspect = useCallback((nodeId:string)=>{setSelected(nodeId);setEdgeSelected(undefined);setInspector(true);},[]);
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
  const controls = useMemo(()=>({update,resize,inspect,providers,bindings,selectProvider,portAction,ordered,reorder,promptLibrary:(nodeId:string)=>setPromptDialog({nodeId}),configs:Object.fromEntries((graph?.nodes ?? []).map(n=>[n.id,n.config]))}),[update,resize,inspect,providers,bindings,selectProvider,portAction,graph,ordered,reorder]);
  const nodes: CircuitFlowNode[] = useMemo(()=>graph?.nodes.flatMap(n=>{
    const m=manifest(n.type,n.version) ?? {
      typeId:n.type,version:n.version,label:'Unresolved · '+n.label,category:'Unresolved',
      description:'Unsupported component',inputs:[],outputs:[],defaults:{},fields:[],capabilities:[],behavior:'pure' as const,configSchema:{}
    };
    const currentAttempt=run?.attempts.find(a=>a.nodeId===n.id);
    const earlier=!!run?.scope && run.scope.mode!=='workflow' && !currentAttempt;
    const a=currentAttempt ?? (earlier ? runs.filter(r=>r.id!==run?.id).flatMap(r=>r.attempts).find(a=>a.nodeId===n.id && a.status==='succeeded') : undefined);
    const incoming=graph.edges.find(e=>e.enabled && e.target===n.id && e.targetPort==='text');
    const upstream=incoming ? run?.attempts.find(a=>a.nodeId===incoming.source) : undefined;
    return [{id:n.id,type:'circuit' as const,position:n.position,selected:selected===n.id,dragHandle:'.node-header',
      style:{width:n.size?.width ?? defaultNodeWidth(m), ...(n.size ? {height:n.size.height} : {})},
      data:{node:n,manifest:m,attempt:a,pinned:!!pins[n.id],earlier,
        executionStatus:execution?.runId===run?.id ? execution?.nodes[n.id] : currentAttempt?.status,
        stale:!!currentAttempt && (dirty || run?.revision!==record?.revision),
        connected:Object.fromEntries(graph.edges.filter(e=>e.enabled && e.target===n.id).map(e=>[e.targetPort,(graph.nodes.find(s=>s.id===e.source)?.label ?? e.source)+' / '+e.sourcePort])),
        preview:upstream?.status==='running' ? upstream.partial : undefined}}];
  }) ?? [],[graph,manifest,run,selected,pins,runs,execution,dirty,record?.revision]);
  const edges: SignalEdge[] = useMemo(()=>graph?.edges.map(e=>({id:e.id,source:e.source,target:e.target,sourceHandle:e.sourcePort,targetHandle:e.targetPort,
    selected:edgeSelected===e.id, type:'signal' as const,
    data:{signalType:(()=>{const n=graph.nodes.find(n=>n.id===e.source);return n && manifest(n.type,n.version)?.outputs.find(p=>p.id===e.sourcePort)?.type;})(),
      delivery:deliveryForEdge(execution,run?.id,e)},
    className:e.enabled ? 'wire' : 'wire disabled'})) ?? [],[graph,edgeSelected,run,execution,manifest]);
  function onNodesChange(changes: NodeChange<CircuitFlowNode>[]) {
    for (const c of changes) {
      if(c.type==='select' && c.selected) {setSelected(c.id);setEdgeSelected(undefined);}
      if(c.type==='position' && c.position && !c.dragging) {
        const pos=c.position;
        const old=graphRef.current?.nodes.find(n=>n.id===c.id)?.position;
        if(old && (old.x!==pos.x || old.y!==pos.y)) edit(g=>({...g,nodes:g.nodes.map(n=>n.id===c.id ? {...n,position:pos}:n)}));
      }
    }
  }
  // React Flow emits position changes throughout a drag. Retain the visual position until the final change.
  const [measured,setMeasured] = useState<Record<string,{width:number;height:number}>>({});
  const [dragPositions,setDragPositions] = useState<Record<string,{x:number;y:number}>>({});
  const renderedNodes = useMemo(()=>nodes.map(n=>({...n,measured:measured[n.id],position:dragPositions[n.id] ?? n.position})),[nodes,dragPositions,measured]);
  function handleNodes(changes: NodeChange<CircuitFlowNode>[]) {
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
    const input=manifest(t.type,t.version)?.inputs.find(p=>p.id===c.targetHandle);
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
    setSelected(nodeId);setEdgeSelected(undefined);
  }
  async function start(scope?:RunScope) {
    if(launchLock.current || (run && !terminal(run))) return;
    launchLock.current=true;hold();setBusy(true);setNotice('');
    try {
      const saved=await flush(true);
      if(!saved) return;
      const p=await api<RunPlan>('/workflows/'+saved.id+'/plan','POST',{revision:saved.revision,...(scope?{scope}:{})});
      setPlan(p);setPlanRevision(saved.revision);
      if(p.requiresPrivateTransfer && !window.confirm('Send private context to these external provider destinations for this run?\n'+p.destinations.map(d=>d.endpoint).join('\n'))) return;
      const r=await api<Run>('/workflows/'+saved.id+'/runs','POST',{planHash:p.hash,approved:true,maxCalls:p.calls,mode:'configured',revision:saved.revision,
        ...(p.requiresPrivateTransfer?{privateTransferApproved:true}:{}),...(scope?{scope}:{})});
      setRun(r);setConsoleOpen(true);void loadRuns(saved.id);
    } catch(e) {if(e instanceof ApiError && e.code==='WORKFLOW_STALE') markConflict(message(e));else setNotice(message(e));}
    finally {launchLock.current=false;setBusy(false);resume();}
  }
  async function pinNode(nodeId:string,runId?:string) {
    if(!record) return;
    try {setPins(await api<Record<string,string>>('/workflows/'+record.id+'/pins/'+nodeId,'PUT',runId?{runId}:{}));}
    catch(e) {setNotice(message(e));}
  }
  async function importGraph(definition:unknown) {
    hold();
    try {
      if(!await flush(true)) return;
      const r=await api<WorkflowRecord>('/workflows','POST',{graph:definition});
      setRecords(old=>[...old,r]);await openRecord(r);setNewDialog(false);
      setNotice('Imported as a new circuit. Bind local providers before running.');
    } catch(e) {setNotice(message(e));} finally {resume();}
  }
  async function importExample(example='controlled-amnesia') {
    try {await importGraph(await api<unknown>('/examples/'+example));}
    catch(e) {setNotice(message(e));}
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
  async function switchRecord(id:string) {
    hold();
    try {
      if(!await flush(true)) return;
      const r=await api<WorkflowRecord>('/workflows/'+id);
      await openRecord(r);
    } catch(e) {setNotice(message(e));} finally {resume();}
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
    if(!run) return;
    try {setRun(await api<Run>('/runs/'+run.id+'/cancel','POST',{}));} catch(e) {setNotice(message(e));}
  }
  async function create() {
    const empty:Workflow={formatVersion:1,name:newName.trim() || 'Untitled circuit',nodes:[],edges:[],bindings:[],viewport:{x:0,y:0,zoom:1}};
    hold();
    try {
      if(!await flush(true)) return;
      const r=await api<WorkflowRecord>('/workflows','POST',{graph:empty});
      setRecords(old=>[...old,r]);await openRecord(r);setNewDialog(false);
    } catch(e) {setNotice(message(e));} finally {resume();}
  }
  function removeSelected() {
    if(edgeSelected) {
      if(window.confirm('Delete selected wire?')) {edit(g=>({...g,edges:g.edges.filter(e=>e.id!==edgeSelected)}));setEdgeSelected(undefined);}
    } else if(selected && window.confirm('Delete selected node and its wires?')) {
      edit(g=>({...g,nodes:g.nodes.filter(n=>n.id!==selected),edges:g.edges.filter(e=>e.source!==selected && e.target!==selected)}));setSelected(undefined);setInspector(false);
    }
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='s') {e.preventDefault();if(!e.repeat) void flush(true);return;}
      if((e.metaKey || e.ctrlKey) && e.key==='Enter') {
        if(settings || newDialog) return;
        e.preventDefault();if(!e.repeat) void start();return;
      }
      if(e.key==='Escape') {setSettings(false);setNewDialog(false);setPromptDialog(undefined);setExportDialog(false);setPalette(undefined);setPendingPort(undefined);return;}
      if((e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
      if(e.key==='/') {e.preventDefault();setLibrary(true);setTimeout(()=>document.querySelector<HTMLInputElement>('[aria-label="Search components"]')?.focus(),0);return;}
      if(e.key.toLowerCase()==='t' && edgeSelected) {e.preventDefault();if(!e.repeat) toggleEdge();return;}
      if((e.key==='Delete' || e.key==='Backspace') && (selected || edgeSelected)) {e.preventDefault();removeSelected();}
    };
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  });
  const privateDocuments=(graph?.nodes ?? []).filter(n=>n.type==='core.context').flatMap(n=>Array.isArray(n.config.documents)?n.config.documents:[])
    .filter(d=>d && typeof d==='object' && d.sensitivity==='private').length;
  const selectedNode=graph?.nodes.find(n=>n.id===selected);
  const attempt=run?.attempts.find(a=>a.nodeId===selected);
  const stale=!!run && (dirty || run.revision!==record?.revision);
  const selectedEdge=graph?.edges.find(e=>e.id===edgeSelected);
  function focusEventNode(nodeId:string) {
    if(!graph?.nodes.some(n=>n.id===nodeId)) return;
    setSelected(nodeId);setEdgeSelected(undefined);
    void flow.fitView({nodes:[{id:nodeId}],padding:0.6,maxZoom:1.15,
      duration:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250});
  }
  function toggleEdge() {
    edit(g=>({...g,edges:g.edges.map(e=>e.id===edgeSelected ? {...e,enabled:!e.enabled}:e)}));
  }
  if(!graph || !record) return <div className="loading">{notice || 'Loading workspace…'}</div>;
  return <div className="bench">
    <header className="topbar">
      <span className="brand-icon" role="img" aria-label="Thinking Circuits"><Icon name="scope" size={27}/></span>
      <select aria-label="Workflow" value={record.id} disabled={busy} onChange={e=>void switchRecord(e.target.value)}>{records.map(r=><option key={r.id} value={r.id}>{r.definition.name}</option>)}</select>
      <button className="new-circuit" disabled={busy} onClick={()=>setNewDialog(true)} title="New circuit"><Icon name="plus" size={15}/> New</button>
      <div className="toolbar-spacer" />
      <span className="local-badge"><i /> LOCAL</span>
      <button className="toolbar-action save-indicator" data-state={saveState} title={saveError || 'Save workflow (Cmd/Ctrl+S)'} onClick={()=>void flush(true)} aria-live="polite">
        <Icon name="save" size={16}/> {saveState==='saving' ? 'Saving' : saveState==='failed' || saveState==='conflict' ? 'Save failed' : saveState==='pending' ? 'Saving' : 'Saved'}
      </button>
      <button className="primary" title="Run workflow (Cmd/Ctrl+Enter)" onClick={()=>void start()} disabled={busy || (!!run && !terminal(run))}><Icon name="play" size={16}/> Run</button>
      <button className="stop" onClick={()=>void stop()} disabled={!run || terminal(run)}><Icon name="stop" size={16}/> Stop</button>
      <button className="toolbar-action" onClick={()=>setPromptDialog({})}>Prompts</button>
      <button className="toolbar-action" onClick={()=>importFile.current?.click()}>Import</button>
      <input hidden ref={importFile} type="file" accept=".json,application/json" onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';
        if(file) void file.text().then(text=>{if(file.size>1048576) throw new Error('Workflow exceeds 1 MiB');return importGraph(JSON.parse(text));}).catch(err=>setNotice(message(err)));
      }}/>
      <button className="toolbar-action" onClick={()=>setExportDialog(true)}>Export</button>
      <button className="toolbar-action" onClick={()=>setSettings(true)}><Icon name="settings" size={16}/> Providers</button>
    </header>
    <div className="workspace">
        <nav className="tool-rail" aria-label="Workbench tools">
          <button title="Component library" aria-label="Components" className={library?'rail-active':''} onClick={()=>setLibrary(!library)}><Icon name="layers"/></button>
          <span className="rail-divider"/>
          <button title="Node inspector" aria-label="Toggle node inspector" className={inspector?'rail-active':''} onClick={()=>setInspector(!inspector)}><Icon name="inspect"/></button>
          <button title="Execution console" aria-label="Toggle execution console" className={consoleOpen?'rail-active':''} onClick={()=>setConsoleOpen(!consoleOpen)}><Icon name="terminal"/></button>
        </nav>
      {library && <aside className="library floating-panel">
        <div className="side-heading"><span className="eyebrow">Component library</span><button aria-label="Collapse library" onClick={()=>setLibrary(false)}>‹</button></div>
        <input aria-label="Search components" placeholder="Search nodes…" value={search} onChange={e=>setSearch(e.target.value)} />
        {[...new Set(catalog.map(m=>m.category))].map(category=>{
          const list=catalog.filter(m=>m.category===category && (m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase()));
          return list.length ? <section key={category}><h3>{category}</h3>{list.map(m=><button className="library-item" key={m.typeId+m.version} onClick={()=>addNode(m)}><span className="library-mark"><Icon name={m.capabilities.includes('llm')?'model':m.renderer?'viewer':'source'} size={17}/></span><span>{m.label}<small>{m.typeId}</small></span></button>)}</section>:null;
        })}
        <div className="library-note">Add a component, then connect its typed ports.</div>
      </aside>}
      <div className="canvas" ref={canvas}>

        <NodeControls.Provider value={controls}>
          <ReactFlow key={newKey} nodes={renderedNodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={handleNodes}
            onEdgesChange={(changes:EdgeChange[])=>{for(const c of changes) if(c.type==='select' && c.selected) {setEdgeSelected(c.id);setSelected(undefined);}}}
            onConnect={connect} isValidConnection={valid} onPaneClick={()=>{setSelected(undefined);setEdgeSelected(undefined);}}
            onNodeClick={(_,n)=>{setSelected(n.id);setEdgeSelected(undefined);}} onEdgeClick={(_,e)=>{setEdgeSelected(e.id);setSelected(undefined);}}
            onNodeDoubleClick={(_,n)=>inspect(n.id)}
            onMoveStart={(event,v)=>{moveStart.current=event ? v : undefined;}}
            onMoveEnd={(event,v)=>{
              const start=moveStart.current;moveStart.current=undefined;
              if(event && start && (Math.abs(v.x-start.x)>0.01 || Math.abs(v.y-start.y)>0.01 || Math.abs(v.zoom-start.zoom)>0.0001)) {
                viewport.current=v;changed();
              }
            }}
            defaultViewport={graph.viewport} fitView={graph.viewport.x===0 && graph.viewport.y===0 && graph.nodes.length>0}
            fitViewOptions={{padding:0.15,maxZoom:1.15}} minZoom={0.2} maxZoom={2} deleteKeyCode={null}
            onDoubleClick={e=>{if((e.target as HTMLElement).classList.contains('react-flow__pane')) {
              const rect=canvas.current!.getBoundingClientRect();
              const pos=flow.screenToFlowPosition({x:e.clientX,y:e.clientY});
              setPalette({...pos,left:Math.min(e.clientX-rect.left,rect.width-220),top:Math.min(e.clientY-rect.top,rect.height-220)});setSearch('');
            }}}
            zoomOnDoubleClick={false}>
            <Background variant={BackgroundVariant.Lines} gap={32} color="#202b31" />
            <Controls position="bottom-right" showInteractive={false} />
          </ReactFlow>
        </NodeControls.Provider>
        {palette && <div className="canvas-palette" style={{left:palette.left,top:palette.top}}>
          <input autoFocus aria-label="Find component" placeholder="Find component…" value={search} onChange={e=>setSearch(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter') {const m=catalog.find(m=>(m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase()));if(m) addNode(m,{x:palette.x,y:palette.y});}}} />
          {catalog.filter(m=>(m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase())).map(m=><button key={m.typeId} onClick={()=>addNode(m,{x:palette.x,y:palette.y})}>{m.label}</button>)}
          <button onClick={()=>setPalette(undefined)}>Close</button>
        </div>}
        <div className="zoom-readout" aria-label="Canvas zoom">{Math.round(zoom*100)}%</div>
        {selectedNode && <div className="selection-tools"><button onClick={()=>inspect(selectedNode.id)}>Inspect</button>
          <button disabled={busy || (!!run && !terminal(run))} onClick={()=>void start({mode:'node',nodeId:selectedNode.id,...(run?{runId:run.id}:{})})}>Run Node</button>
          <button disabled={busy || (!!run && !terminal(run))} onClick={()=>void start({mode:'upstream',nodeId:selectedNode.id})}>Run Upstream</button>
          {attempt?.status==='succeeded' && run && <button title={'Repeat inputs from run '+run.id.slice(0,8)+' with current settings'} onClick={()=>void start({mode:'replay',nodeId:selectedNode.id,runId:run.id})}>Rerun inputs</button>}
          {pins[selectedNode.id] ? <button onClick={()=>void pinNode(selectedNode.id)}>Unpin</button> :
            attempt?.status==='succeeded' && Object.keys(attempt.outputs ?? {}).length===1 && run &&
            <button onClick={()=>void pinNode(selectedNode.id,run.id)}>Pin Output</button>}<button onClick={()=>{
          const node={...structuredClone(selectedNode),id:id(),position:{x:selectedNode.position.x+40,y:selectedNode.position.y+60}};
          if(node.type==='core.context' && Array.isArray(node.config.documents))
            node.config.documents=node.config.documents.map(d=>({...d,sourceId:crypto.randomUUID()}));
          edit(g=>({...g,nodes:[...g.nodes,node]}));setSelected(node.id);
        }}>Duplicate</button><button onClick={removeSelected}>Delete</button></div>}
        {selectedEdge && <div className="selection-tools"><button onClick={toggleEdge}>{selectedEdge.enabled?'Disable':'Enable'} wire</button><button onClick={removeSelected}>Delete</button></div>}
      </div>
    </div>
    <div className="lower-bar">
      <button onClick={()=>setInspector(!inspector)}>{inspector?'▾':'▴'} Inspector</button>
      <button onClick={()=>setConsoleOpen(!consoleOpen)}>{consoleOpen?'▾':'▴'} Console</button>
      <span className="toolbar-spacer" />
      <span className="run-state">{run ? run.status + ' · ' + run.calls + ' calls' : 'No execution yet'}</span>
      <select aria-label="Run history" value={run?.id ?? ''} onChange={e=>{const r=runs.find(r=>r.id===e.target.value);if(r) setRun(r);}}>
        <option value="" disabled>Run history</option>{run && !runs.some(r=>r.id===run.id) && <option value={run.id}>{run.id.slice(0,8)}</option>}
        {runs.map(r=><option key={r.id} value={r.id}>{new Date(r.startedAt).toLocaleTimeString()} · {r.status}</option>)}
      </select>
    </div>
    {(inspector || consoleOpen) && <div ref={dockRef} className={'dock '+(consoleOpen?'console-open':'')} style={consoleOpen?{height:consoleHeight}:undefined}>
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
          tab==='Settings' ? <pre>{JSON.stringify({config:selectedNode.config,inputs:manifest(selectedNode.type,selectedNode.version)?.inputs.map(p=>({
            port:p.id,mode:graph.edges.some(e=>e.enabled && e.target===selected && e.targetPort===p.id)?'Connected':'Unconnected'
          })),fields:manifest(selectedNode.type,selectedNode.version)?.fields.filter(f=>f.overriddenBy).map(f=>({
            field:f.key,mode:graph.edges.some(e=>e.enabled && e.target===selected && e.targetPort===f.overriddenBy)?'Connected':'Inline fallback'
          }))},null,2)}</pre> :
          tab==='Inputs' ? <pre>{attempt ? JSON.stringify({sources:Object.fromEntries(Object.entries(attempt.inputs).map(([port,values])=>[port,values.map(v=>v.source ?? 'Local value')])),values:attempt.inputs,pinnedFrom:attempt.pinnedFrom},null,2) : 'No recorded inputs.'}</pre> :
          tab==='Outputs' ? <pre>{attempt?.outputs ? JSON.stringify(attempt.outputs,null,2) : 'No committed output.'}</pre> :
          tab==='Raw' ? <pre>{attempt?.request ? JSON.stringify(attempt.request,null,2) : 'No provider request recorded.'}</pre> :
          <pre>{attempt ? JSON.stringify({status:attempt.status,provider:attempt.provider && {alias:attempt.provider.alias,model:attempt.provider.model,endpoint:attempt.provider.endpoint},startedAt:attempt.startedAt,firstContentAt:attempt.firstContentAt,endedAt:attempt.endedAt,durationMs:attempt.startedAt && attempt.endedAt ? Date.parse(attempt.endedAt)-Date.parse(attempt.startedAt) : undefined,usage:attempt.usage ?? 'Unknown',partial:attempt.partial,pinnedFrom:attempt.pinnedFrom,error:attempt.error},null,2) : 'No recorded execution.'}</pre>}</div>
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
    {newDialog && <div className="modal-backdrop"><section className="dialog" role="dialog" aria-label="New circuit"><h2>New circuit</h2><label>Name<input value={newName} onChange={e=>setNewName(e.target.value)} maxLength={200} /></label><div className="actions"><button onClick={()=>void importExample()}>Controlled Amnesia example</button><button onClick={()=>void importExample('context-laboratory')}>Context Laboratory example</button><button onClick={()=>setNewDialog(false)}>Cancel</button><button className="primary" onClick={()=>void create()}>Create</button></div></section></div>}
  </div>;
}
export function Workbench() { return <ReactFlowProvider><Bench /></ReactFlowProvider>; }

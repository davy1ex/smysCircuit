import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Controls, useReactFlow, useViewport } from '@xyflow/react';
import type { Connection, Edge, NodeChange, EdgeChange, NodeTypes } from '@xyflow/react';
import type { Manifest, Provider, Workflow, WorkflowRecord, Run, RunPlan, RunEvent } from '@circuits/contracts';
import { CircuitCard, NodeControls, defaultNodeWidth } from '../../features/circuit-node/index.tsx';
import type { CircuitFlowNode } from '../../features/circuit-node/index.tsx';
import { ProvidersDialog } from '../../features/providers/index.tsx';
import { api, message } from '../../shared/api.ts';
import { Markdown } from '../../entities/markdown/index.tsx';
import { Icon } from '../../shared/icons.tsx';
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
  const viewport = useRef({x:0,y:0,zoom:1});
  const [records,setRecords] = useState<WorkflowRecord[]>([]);
  const [record,setRecord] = useState<WorkflowRecord>();
  const [graph,setGraph] = useState<Workflow>();
  const [catalog,setCatalog] = useState<Manifest[]>([]);
  const [bindings,setBindings] = useState<Record<string,string>>({});
  const [providers,setProviders] = useState<Provider[]>([]);
  const [dirty,setDirty] = useState(false);
  const [selected,setSelected] = useState<string>();
  const [edgeSelected,setEdgeSelected] = useState<string>();
  const [library,setLibrary] = useState(false);
  const [inspector,setInspector] = useState(false);
  const [tab,setTab] = useState('Inputs');
  const [search,setSearch] = useState('');
  const [settings,setSettings] = useState(false);
  const [plan,setPlan] = useState<RunPlan>();
  const [sensitivity,setSensitivity] = useState<'local'|'non-sensitive'|'sensitive'>('non-sensitive');
  const [consent,setConsent] = useState(false);
  const [run,setRun] = useState<Run>();
  const [runs,setRuns] = useState<Run[]>([]);
  const [events,setEvents] = useState<RunEvent[]>([]);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const [newDialog,setNewDialog] = useState(false);
  const [newName,setNewName] = useState('Untitled circuit');
  const [consoleOpen,setConsoleOpen] = useState(false);
  const [pendingPort,setPendingPort] = useState<{node:string;port:string}>();
  const [palette,setPalette] = useState<{x:number;y:number;left:number;top:number}>();
  const [newKey,setNewKey] = useState(0);
  const openRequest = useRef(0);
  const graphRef = useRef(graph); graphRef.current = graph;
  const manifest = useCallback((type:string,version:string)=>catalog.find(m=>m.typeId===type && m.version===version),[catalog]);
  const loadProviders = useCallback(async()=>setProviders(await api<Provider[]>('/providers')),[]);
  const loadRuns = useCallback(async(workflowId:string)=>setRuns(await api<Run[]>('/workflows/'+workflowId+'/runs')),[]);
  async function openRecord(r: WorkflowRecord) {
    const request=++openRequest.current;
    try {
      const [localBindings,history]=await Promise.all([
        api<Record<string,string>>('/workflows/'+r.id+'/provider-bindings'),
        api<Run[]>('/workflows/'+r.id+'/runs')
      ]);
      if(request!==openRequest.current) return;
      setRecord(r); setGraph(structuredClone(r.definition)); viewport.current = r.definition.viewport;
      setBindings(localBindings);setRuns(history);setRun(history[0]);setEvents([]);
      setDirty(false); setSelected(undefined); setEdgeSelected(undefined); setNewKey(k=>k+1);
    } catch(e) {setNotice(message(e));}
  }
  useEffect(()=>{
    void Promise.all([api<WorkflowRecord[]>('/workflows'),api<Manifest[]>('/components'),api<Provider[]>('/providers')])
      .then(([rs,ms,ps])=>{setRecords(rs);setCatalog(ms);setProviders(ps);if(rs[0]) openRecord(rs[0]);})
      .catch(e=>setNotice(message(e)));
    // Initial workspace load.
  },[]);
  useEffect(()=>{
    if (!run?.id) return;
    const runId = run.id;
    let last = 0, alive = true, timer: ReturnType<typeof setTimeout> | undefined;
    setEvents([]);
    const stream = new EventSource('/api/runs/'+runId+'/events');
    const refresh = () => {
      if (timer) return;
      timer = setTimeout(()=>{
        timer = undefined;
        void api<Run>('/runs/'+runId).then(r=>{if(alive) {setRun(r);setRuns(old=>[r,...old.filter(x=>x.id!==r.id)]);}}).catch(e=>{if(alive) setNotice(message(e));});
      },60);
    };
    stream.onmessage = e => {
      const ev = JSON.parse(e.data) as RunEvent;
      if (ev.seq <= last) return;
      last = ev.seq; setEvents(old=>[...old,ev].slice(-2000));
      if (ev.type === 'run.terminal') { stream.close(); refresh(); }
      else if (!terminal(run)) refresh();
    };
    stream.onerror = () => { if (alive && terminal(run)) stream.close(); };
    return ()=>{alive=false;stream.close();if(timer) clearTimeout(timer);};
    // Subscribe once per run; terminal state is reconciled from the server.
  },[run?.id]);
  function edit(fn:(g:Workflow)=>Workflow) { setGraph(g=>g ? fn(g) : g); setDirty(true); }
  const update = useCallback((nodeId:string,config:Record<string,unknown>)=>{
    setGraph(g=>g ? {...g,nodes:g.nodes.map(n=>n.id===nodeId ? {...n,config:{...n.config,...config}}:n)}:g); setDirty(true);
  },[]);
  const inspect = useCallback((nodeId:string)=>{setSelected(nodeId);setEdgeSelected(undefined);setInspector(true);},[]);
  const resize = useCallback((nodeId:string,size:{width:number;height:number})=>{
    setGraph(g=>g ? {...g,nodes:g.nodes.map(n=>n.id===nodeId ? {...n,size}:n)}:g);setDirty(true);
  },[]);
  const selectProvider = useCallback((nodeId:string,field:string,providerId:string)=>{
    const g=graphRef.current;
    const node=g?.nodes.find(n=>n.id===nodeId);
    if(!g || !node) return;
    if (!providerId) { update(nodeId,{[field]:''}); return; }
    const oldAlias=String(node.config[field] ?? '');
    const shared=g.nodes.some(n=>n.id!==nodeId && n.config[field]===oldAlias);
    const alias=oldAlias && !shared ? oldAlias : 'model-'+nodeId;
    setBindings(b=>({...b,[alias]:providerId}));
    setGraph(current=>current ? {...current,
      nodes:current.nodes.map(n=>n.id===nodeId ? {...n,config:{...n.config,[field]:alias}}:n),
      bindings:current.bindings.some(x=>x.alias===alias) ? current.bindings : [...current.bindings,{alias,kind:'provider',label:'Local model'}]
    }:current);
    setDirty(true);
  },[update]);
  const controls = useMemo(()=>({update,resize,inspect,providers,bindings,selectProvider,portAction,configs:Object.fromEntries((graph?.nodes ?? []).map(n=>[n.id,n.config]))}),[update,resize,inspect,providers,bindings,selectProvider,portAction,graph]);
  const nodes: CircuitFlowNode[] = useMemo(()=>graph?.nodes.flatMap(n=>{
    const m=manifest(n.type,n.version); if(!m) return [];
    const a=run?.attempts.find(a=>a.nodeId===n.id);
    const incoming=graph.edges.find(e=>e.enabled && e.target===n.id && e.targetPort==='text');
    const upstream=incoming ? run?.attempts.find(a=>a.nodeId===incoming.source) : undefined;
    return [{id:n.id,type:'circuit' as const,position:n.position,selected:selected===n.id,dragHandle:'.node-header',
      style:{width:n.size?.width ?? defaultNodeWidth(m), ...(n.size ? {height:n.size.height} : {})},
      data:{node:n,manifest:m,attempt:a,preview:upstream?.status==='running' ? upstream.partial : undefined}}];
  }) ?? [],[graph,manifest,run,selected]);
  const edges: SignalEdge[] = useMemo(()=>graph?.edges.map(e=>({id:e.id,source:e.source,target:e.target,sourceHandle:e.sourcePort,targetHandle:e.targetPort,
    selected:edgeSelected===e.id, type:'signal' as const,
    data:{active:!dirty && e.enabled && run?.status==='running' && run.revision===record?.revision &&
      !!run.attempts.some(a=>(a.nodeId===e.source || a.nodeId===e.target) && a.status==='running')},
    className:e.enabled ? 'wire' : 'wire disabled'})) ?? [],[graph,edgeSelected,run,record?.revision,dirty]);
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
    if(!out || !input || out.type!==input.type) return false;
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
    edit(g=>({...g,edges:[...g.edges,{id:id(),source:c.source,sourcePort:c.sourceHandle!,target:c.target,targetPort:c.targetHandle!,enabled:true,order:0}]}));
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
    edit(g=>({...g,nodes:[...g.nodes,{id:nodeId,type:m.typeId,version:m.version,label:m.label,position,config:structuredClone(m.defaults)}]}));
    setSelected(nodeId);setEdgeSelected(undefined);
  }
  async function save(): Promise<WorkflowRecord | undefined> {
    if(!record || !graph) return;
    setBusy(true);
    try {
      const saved=await api<WorkflowRecord>('/workflows/'+record.id,'PUT',{revision:record.revision,graph:{...graph,viewport:viewport.current},providerBindings:bindings});
      setRecord(saved);setGraph(saved.definition);setDirty(false);setRecords(old=>old.map(r=>r.id===saved.id?saved:r));setNotice('Circuit saved.');
      return saved;
    } catch(e) {setNotice(message(e));return undefined;} finally {setBusy(false);}
  }
  async function review() {
    if(!record || dirty) return;
    try {
      const p=await api<RunPlan>('/workflows/'+record.id+'/plan','POST',{});
      setPlan(p);setConsent(false);setSensitivity('non-sensitive');setNotice('');
    } catch(e) {setNotice(message(e));}
  }
  async function start() {
    if(!plan || !record || !consent) return;
    setBusy(true);
    try {
      const r=await api<Run>('/workflows/'+record.id+'/runs','POST',{planHash:plan.hash,approved:true,maxCalls:plan.calls,sensitivity});
      setRun(r);setPlan(undefined);setConsoleOpen(true);setNotice('');void loadRuns(record.id);
    } catch(e) {setNotice(message(e));setPlan(undefined);} finally {setBusy(false);}
  }
  async function stop() {
    if(!run) return;
    try {setRun(await api<Run>('/runs/'+run.id+'/cancel','POST',{}));} catch(e) {setNotice(message(e));}
  }
  async function create() {
    const empty:Workflow={formatVersion:1,name:newName.trim() || 'Untitled circuit',nodes:[],edges:[],bindings:[],viewport:{x:0,y:0,zoom:1}};
    try {
      const r=await api<WorkflowRecord>('/workflows','POST',{graph:empty});
      setRecords(old=>[...old,r]);openRecord(r);setNewDialog(false);
    } catch(e) {setNotice(message(e));}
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
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='s') {e.preventDefault();void save();return;}
      if((e.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
      if(e.key==='Escape') {setPlan(undefined);setSettings(false);setNewDialog(false);setPalette(undefined);setPendingPort(undefined);return;}
      if(e.key==='/') {e.preventDefault();setLibrary(true);setTimeout(()=>document.querySelector<HTMLInputElement>('[aria-label="Search components"]')?.focus(),0);return;}
      if((e.key==='Delete' || e.key==='Backspace') && (selected || edgeSelected)) {e.preventDefault();removeSelected();}
    };
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
  });
  const selectedNode=graph?.nodes.find(n=>n.id===selected);
  const attempt=run?.attempts.find(a=>a.nodeId===selected);
  const stale=!!run && (dirty || run.revision!==record?.revision);
  const selectedEdge=graph?.edges.find(e=>e.id===edgeSelected);
  const displayedEvents=events.filter(e=>!selected || !inspector || e.nodeId===selected);
  function toggleEdge() {
    edit(g=>({...g,edges:g.edges.map(e=>e.id===edgeSelected ? {...e,enabled:!e.enabled}:e)}));
  }
  if(!graph || !record) return <div className="loading">{notice || 'Loading workspace…'}</div>;
  return <div className="bench">
    <header className="topbar">
      <div className="brand"><span className="brand-icon"><Icon name="scope" size={27}/></span><div><strong>Thinking Circuits</strong><small>INFERENCE LAB</small></div></div>
      <div className="toolbar-divider" />
      <select aria-label="Workflow" value={record.id} onChange={e=>{
        if(dirty && !window.confirm('Discard unsaved changes?')) return;
        const r=records.find(r=>r.id===e.target.value);if(r) openRecord(r);
      }}>{records.map(r=><option key={r.id} value={r.id}>{r.definition.name}</option>)}</select>
      <button className="new-circuit" onClick={()=>setNewDialog(true)} title="New circuit"><Icon name="plus" size={15}/> New</button>
      <div className="toolbar-spacer" />
      <span className="local-badge"><i /> LOCAL</span>
      <button className="toolbar-action" onClick={()=>void save()} disabled={busy || !dirty}><Icon name="save" size={16}/> Save{dirty ? ' •' : ''}</button>
      <button className="primary" onClick={()=>void review()} disabled={dirty || busy || (!!run && !terminal(run))}><Icon name="play" size={16}/> Run</button>
      <button className="stop" onClick={()=>void stop()} disabled={!run || terminal(run)}><Icon name="stop" size={16}/> Stop</button>
      <button className="toolbar-action" onClick={()=>setSettings(true)}><Icon name="settings" size={16}/> Providers</button>
    </header>
    <div className="workspace">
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
        <nav className="tool-rail" aria-label="Workbench tools">
          <button title="Component library" aria-label="Components" className={library?'rail-active':''} onClick={()=>setLibrary(!library)}><Icon name="layers"/></button>
          <span className="rail-divider"/>
          <button title="Node inspector" aria-label="Toggle node inspector" className={inspector?'rail-active':''} onClick={()=>setInspector(!inspector)}><Icon name="inspect"/></button>
          <button title="Execution console" aria-label="Toggle execution console" className={consoleOpen?'rail-active':''} onClick={()=>setConsoleOpen(!consoleOpen)}><Icon name="terminal"/></button>
        </nav>
        <NodeControls.Provider value={controls}>
          <ReactFlow key={newKey} nodes={renderedNodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={handleNodes}
            onEdgesChange={(changes:EdgeChange[])=>{for(const c of changes) if(c.type==='select' && c.selected) {setEdgeSelected(c.id);setSelected(undefined);}}}
            onConnect={connect} isValidConnection={valid} onPaneClick={()=>{setSelected(undefined);setEdgeSelected(undefined);}}
            onNodeClick={(_,n)=>{setSelected(n.id);setEdgeSelected(undefined);}} onEdgeClick={(_,e)=>{setEdgeSelected(e.id);setSelected(undefined);}}
            onNodeDoubleClick={(_,n)=>inspect(n.id)}
            onMoveEnd={(event,v)=>{if(event) {viewport.current=v;setDirty(true);}}}
            defaultViewport={graph.viewport} fitView={graph.viewport.x===0 && graph.viewport.y===0 && graph.nodes.length>0}
            fitViewOptions={{padding:0.15,maxZoom:1.15}} minZoom={0.2} maxZoom={2} deleteKeyCode={null}
            onDoubleClick={e=>{if((e.target as HTMLElement).classList.contains('react-flow__pane')) {
              const rect=canvas.current!.getBoundingClientRect();
              const pos=flow.screenToFlowPosition({x:e.clientX,y:e.clientY});
              setPalette({...pos,left:Math.min(e.clientX-rect.left,rect.width-220),top:Math.min(e.clientY-rect.top,rect.height-220)});setSearch('');
            }}}
            zoomOnDoubleClick={false}>
            <Background variant={BackgroundVariant.Lines} gap={32} color="#263139" />
            <Controls position="bottom-right" showInteractive={false} />
          </ReactFlow>
        </NodeControls.Provider>
        <div className="canvas-label"><span className="eyebrow"><i className="canvas-indicator"/> CIRCUIT WORKSPACE</span><strong>{graph.name}</strong><small>{graph.nodes.length} nodes · {graph.edges.length} wires{stale ? ' · Previous results stale' : ''}</small></div>
        {palette && <div className="canvas-palette" style={{left:palette.left,top:palette.top}}>
          <input autoFocus aria-label="Find component" placeholder="Find component…" value={search} onChange={e=>setSearch(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter') {const m=catalog.find(m=>(m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase()));if(m) addNode(m,{x:palette.x,y:palette.y});}}} />
          {catalog.filter(m=>(m.label+' '+m.typeId).toLowerCase().includes(search.toLowerCase())).map(m=><button key={m.typeId} onClick={()=>addNode(m,{x:palette.x,y:palette.y})}>{m.label}</button>)}
          <button onClick={()=>setPalette(undefined)}>Close</button>
        </div>}
        <div className="zoom-readout" aria-label="Canvas zoom">{Math.round(zoom*100)}%</div>
        {selectedNode && <div className="selection-tools"><button onClick={()=>inspect(selectedNode.id)}>Inspect</button><button onClick={()=>{
          const node={...structuredClone(selectedNode),id:id(),position:{x:selectedNode.position.x+40,y:selectedNode.position.y+60}};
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
    {(inspector || consoleOpen) && <div className="dock">
      {inspector && <section className="inspector"><div className="dock-heading"><strong>{selectedNode?.label ?? 'Node inspector'}</strong><span>{stale?'STALE SNAPSHOT':''}</span></div>
        <div className="tabs">{['Settings','Inputs','Execution','Outputs','Raw'].map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
        <div className="inspector-content">{!selectedNode ? 'Select a node to inspect its recorded data.' :
          tab==='Settings' ? <pre>{JSON.stringify(selectedNode.config,null,2)}</pre> :
          tab==='Inputs' ? <pre>{attempt ? JSON.stringify(attempt.inputs,null,2) : 'No recorded inputs.'}</pre> :
          tab==='Outputs' ? <pre>{attempt?.outputs ? JSON.stringify(attempt.outputs,null,2) : 'No committed output.'}</pre> :
          tab==='Raw' ? <pre>{attempt?.request ? JSON.stringify(attempt.request,null,2) : 'No provider request recorded.'}</pre> :
          <pre>{attempt ? JSON.stringify({status:attempt.status,startedAt:attempt.startedAt,firstContentAt:attempt.firstContentAt,endedAt:attempt.endedAt,usage:attempt.usage ?? 'Unknown',error:attempt.error},null,2) : 'No recorded execution.'}</pre>}</div>
      </section>}
      {consoleOpen && <section className="console"><div className="dock-heading"><strong>Execution events</strong><span>{run?.status ?? 'IDLE'}</span></div>
        <div className="event-list">{displayedEvents.length ? displayedEvents.map(ev=><div key={ev.seq}><small>#{ev.seq}</small> {ev.type} <span>{ev.nodeId}</span>
          {ev.type==='response.delta' && <Markdown text={String(ev.data.text ?? '')} />}</div>):'No recorded events.'}</div>
      </section>}
    </div>}
    {notice && <div className="toast" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss message">×</button></div>}
    {settings && <ProvidersDialog providers={providers} onClose={()=>setSettings(false)} onChange={loadProviders} />}
    {plan && <div className="modal-backdrop"><section className="dialog plan-dialog" role="dialog" aria-modal="true" aria-label="Review execution">
      <div className="dialog-head"><div><span className="eyebrow">EXECUTION AUTHORIZATION</span><h2>Review circuit run</h2></div><button onClick={()=>setPlan(undefined)}>×</button></div>
      <p>Maximum {plan.calls} model calls. Each destination receives the connected input and configured instructions.</p>
      <div className="plan-list">{plan.destinations.map(p=><div key={p.id}><strong>{p.model}</strong><small>{p.endpoint}</small></div>)}</div>
      <details open><summary>Configured text sources and instructions</summary>{plan.sources.map(s=><div key={s.nodeId}><small>{s.nodeId}</small><pre>{s.text || '(empty)'}</pre></div>)}</details>
      {plan.derived && <p>Model output may be forwarded to another model.</p>}
      <label>Input sensitivity<select value={sensitivity} onChange={e=>setSensitivity(e.target.value as typeof sensitivity)}><option value="non-sensitive">Non-sensitive</option><option value="sensitive">Sensitive</option><option value="local">Local only</option></select></label>
      <label className="check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} /> I authorize these destinations, inputs and {plan.calls} calls.</label>
      <div className="actions"><button onClick={()=>setPlan(undefined)}>Cancel</button><button className="primary" disabled={!consent || busy || (sensitivity==='local' && plan.destinations.some(p=>!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(p.endpoint)))} onClick={()=>void start()}>Start run</button></div>
    </section></div>}
    {newDialog && <div className="modal-backdrop"><section className="dialog" role="dialog" aria-label="New circuit"><h2>New circuit</h2><label>Name<input value={newName} onChange={e=>setNewName(e.target.value)} maxLength={200} /></label><div className="actions"><button onClick={()=>setNewDialog(false)}>Cancel</button><button className="primary" onClick={()=>void create()}>Create</button></div></section></div>}
  </div>;
}
export function Workbench() { return <ReactFlowProvider><Bench /></ReactFlowProvider>; }

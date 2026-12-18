import {KnowledgeLibrary} from '../../features/knowledge/index.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import type { ActiveRun, Provider, Run, Workflow, WorkflowCard, WorkflowDescription, WorkflowRecord } from '@circuits/contracts';
import type { GraphClipboard } from '../../features/graph-clipboard/index.ts';
import { api, message } from '../../shared/api.ts';
import { Icon } from '../../shared/icons.tsx';
import { Bench } from './editor.tsx';
import {WorkflowLibraryView} from '../../features/workflow-library/index.tsx';
import type { SaveState } from '../../features/workflow-persistence/index.ts';
import {WorkspaceRail} from '../../features/workspace-shell/index.tsx';
import {ProvidersDialog} from '../../features/providers/index.tsx';
import {PromptLibraryDialog} from '../../features/prompt-library/index.tsx';

export type EditorHandle={flush:()=>Promise<WorkflowRecord|undefined>;rename:(name:string)=>Promise<WorkflowRecord|undefined>};
export type EditorProps={
  initial:WorkflowRecord; active:boolean; activeRun:ActiveRun|null; probing:boolean;
  onSaved:(r:WorkflowRecord)=>void; onOpen:(r:WorkflowRecord)=>void; onNew:()=>void;
  onWorkflows:()=>void; onTemplates:()=>void; workflowLibrary:boolean;
  onRunStarted:(r:Run)=>void; onRunFinished:(r:Run)=>void; tabBar:React.ReactNode;
  onStatus:(id:string,state:SaveState)=>void; clipboard:GraphClipboard; editorRef:(handle:EditorHandle|null)=>void;
  monitor:boolean;onMonitor:(id:string,value:boolean)=>void;
  dock:DockPreference;onDock:(id:string,patch:Partial<DockPreference>)=>void;
};
const storageKey='thinking-circuits.workspace.v1';
import type {DockPreference} from '../../features/operator-workspace/index.tsx';
export const defaultDock:DockPreference={open:false,width:420,maximized:false,mode:'operate'};
type Preferences={tabs:string[];active?:string;modes?:Record<string,'editor'|'operator'>;docks?:Record<string,Partial<DockPreference>>};
function readPreferences():Preferences|undefined {
  try {
    const raw=JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Preferences|null;
    if(raw && Array.isArray(raw.tabs) && raw.tabs.every(id=>typeof id==='string'))
      return {tabs:[...new Set(raw.tabs)],active:raw.active,modes:raw.modes,docks:raw.docks};
  } catch { /* Storage may be unavailable. */ }
}
const blank=(name:string):Workflow=>({formatVersion:1,name,nodes:[],edges:[],bindings:[],viewport:{x:0,y:0,zoom:1}});
const examples=[
  ['flip-flop-detector','Flip-Flop Detector — Переобувометр'],
  ['chat-reconstructed','Chat Reconstructed — Conventional AI Messenger'],
  ['multichat','MultiChat — Independent Perspectives'],
  ['intellectual-conference','Intellectual Conference — Programmable Group Discussion'],
  ['useless-messenger','The Useless Messenger — AI Talking to AI'],
  ['hello-intelligence','Hello Intelligence'],
  ['chatgpt-disassembled','ChatGPT Disassembled'],
  ['controlled-amnesia','Controlled Amnesia'],
  ['late-friend-amnesia','Controlled Amnesia — Late Friend'],
  ['internet-argument-machine','Internet Argument Machine'],
  ['broken-telephone','Broken Telephone'],
  ['human-interlock',"I Didn't Ask You To"],
  ['brain-gym','Brain Gym'], ['brain-gym-v2','Brain Gym v2 — Adaptive Training'],
  ['brain-gym-v3','Brain Gym v3 — Adaptive Tutor'], ['adaptive-interview','Adaptive Interview'],
  ['temperature-bench','Temperature Bench'],
  ['intellectual-department','Intellectual Department'],
  ['genesis-machine','Genesis Machine — The Future of Intelligence'],
  ['personal-context-laboratory','Personal Context Laboratory'],
  ['digital-conscience','Digital Conscience'],['writing-style-context','Writing Style Context'],['know-thyself','Know Thyself'],['copium-detector','Copium Detector — Artificial Conscience']
] as const;
const diagnostic=['context-laboratory','Context Laboratory'] as const;
const featured=['hello-intelligence','chat-reconstructed','multichat','intellectual-conference','brain-gym-v3','know-thyself','copium-detector','genesis-machine'];
const summaries:Record<string,string>={
  'chatgpt-disassembled':'Inspect how explicit instructions, context and messages form a model request.',
  'controlled-amnesia':'Compare two critics with and without an opinion in their context.',
  'late-friend-amnesia':'Compare four responses with different facts, opinions and identity context.',
  'internet-argument-machine':'Generate opposing arguments and evaluate their reasoning.',
  'broken-telephone':'Follow a task through five sequential text relays.',
  'human-interlock':'Review or edit a decoded task before the executor receives it.',
  'brain-gym':'Practice an exercise and submit an answer for evaluation.',
  'brain-gym-v2':'Practice with a bounded feedback loop and numeric answer checks.',
  'adaptive-interview':'Answer an interviewer who adapts the next question.',
  'temperature-bench':'Compare responses with explicitly configured sampling settings.',
  'intellectual-department':'Inspect a six-call sequence of ideas, reviews and synthesis.',
  'personal-context-laboratory':'Compare requests using selected local knowledge sources.',
  'digital-conscience':'Evaluate a decision against selected personal criteria.',
  'writing-style-context':'Explore writing with explicitly selected style context.',
  'useless-messenger':'Observe a bounded conversation between AI participants.'
};

type ExampleCategory='Practical'|'Learning'|'Playful';
type ExampleInfo={category:ExampleCategory;complexity:'Introductory'|'Intermediate'|'Advanced';interaction:string};
const exampleInfo:Record<string,ExampleInfo>={
  'hello-intelligence':{category:'Practical',complexity:'Introductory',interaction:'No follow-up input'},
  'chat-reconstructed':{category:'Practical',complexity:'Introductory',interaction:'Repeated messages'},
  'multichat':{category:'Practical',complexity:'Intermediate',interaction:'Repeated messages'},
  'intellectual-conference':{category:'Learning',complexity:'Advanced',interaction:'Repeated messages'},
  'chatgpt-disassembled':{category:'Learning',complexity:'Introductory',interaction:'No follow-up input'},
  'controlled-amnesia':{category:'Learning',complexity:'Intermediate',interaction:'No follow-up input'},
  'late-friend-amnesia':{category:'Learning',complexity:'Advanced',interaction:'No follow-up input'},
  'internet-argument-machine':{category:'Playful',complexity:'Intermediate',interaction:'No follow-up input'},
  'broken-telephone':{category:'Playful',complexity:'Intermediate',interaction:'No follow-up input'},
  'human-interlock':{category:'Learning',complexity:'Introductory',interaction:'Human review'},
  'brain-gym':{category:'Practical',complexity:'Introductory',interaction:'Human answer'},
  'brain-gym-v2':{category:'Practical',complexity:'Intermediate',interaction:'Repeated answers'},
  'brain-gym-v3':{category:'Practical',complexity:'Intermediate',interaction:'Repeated answers'},
  'adaptive-interview':{category:'Practical',complexity:'Intermediate',interaction:'Repeated answers'},
  'temperature-bench':{category:'Learning',complexity:'Intermediate',interaction:'No follow-up input'},
  'intellectual-department':{category:'Learning',complexity:'Advanced',interaction:'No follow-up input'},
  'genesis-machine':{category:'Playful',complexity:'Advanced',interaction:'No follow-up input'},
  'personal-context-laboratory':{category:'Learning',complexity:'Intermediate',interaction:'No follow-up input'},
  'digital-conscience':{category:'Practical',complexity:'Intermediate',interaction:'No follow-up input'},
  'writing-style-context':{category:'Practical',complexity:'Intermediate',interaction:'No follow-up input'},
  'know-thyself':{category:'Practical',complexity:'Advanced',interaction:'Repeated answers and review'},
  'copium-detector':{category:'Practical',complexity:'Advanced',interaction:'No follow-up input'},
  'useless-messenger':{category:'Playful',complexity:'Intermediate',interaction:'No follow-up input'},
  'flip-flop-detector':{category:'Learning',complexity:'Intermediate',interaction:'No follow-up input'}
};
function ExampleList({catalog,choose,working,newDialog=false}:{catalog:Record<string,WorkflowDescription|undefined>;choose:(id:string)=>void;working:boolean;newDialog?:boolean}) {
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('All');
  const rank=(key:string)=>key==='hello-intelligence'?-1:featured.includes(key)?featured.indexOf(key):99;
  const matches=[...examples].sort(([a],[b])=>rank(a)-rank(b)).filter(([key,label])=>
    (category==='All' || exampleInfo[key]?.category===category) &&
    (label+' '+(catalog[key]?.summary ?? summaries[key] ?? '')+' '+exampleInfo[key]?.category).toLowerCase().includes(query.toLowerCase().trim()));
  return <div className="example-cards"><strong>Example workflows</strong>
    <p className="example-intro">Start with Hello Intelligence for one task and one model response.</p>
    <input aria-label="Search example workflows" placeholder="Search examples…" value={query} onChange={e=>setQuery(e.target.value)}/>
    <label className="example-filter">Show<select aria-label="Example category" value={category} onChange={e=>setCategory(e.target.value)}>
      {['All','Practical','Learning','Playful'].map(c=><option key={c}>{c}</option>)}
    </select></label>
    <div className="example-list-items">{matches.map(([key,label])=>{
      const d=catalog[key],info=exampleInfo[key];
      return <div className="example-card" key={key}>
        <button aria-label={label+(newDialog?' example':'')} disabled={working} onClick={()=>choose(key)}>{d?.title ?? label}</button>
        <small>{info?.category} · {info?.complexity} · {info?.interaction}</small>
        {(d?.summary || summaries[key]) && <p>{d?.summary ?? summaries[key]}</p>}
        {d && <details><summary>Inputs and results</summary>
          <p>First steps · {d.steps.join(' ') || 'See workflow guide.'}</p>
          <p>Inputs and resources · {d.resources.join(' ') || 'See workflow guide.'}</p>
          <p>Result · {d.outputs.join(' ')}</p>
        </details>}
      </div>
    })}
    {!matches.length && <p role="status">No examples match. Try another search or choose All.</p>}</div>
    <small>Knowledge examples create fresh fictional local resources.</small>
  </div>;
}

export function Workspace() {
  const [records,setRecords]=useState<WorkflowRecord[]>([]);
  const [tabs,setTabs]=useState<string[]>([]);
  const [active,setActive]=useState<string>();
  const [monitors,setMonitors]=useState<Record<string,boolean>>(()=>{
    try {return JSON.parse(localStorage.getItem('thinking-circuits.monitor.v1') ?? '{}') as Record<string,boolean>;} catch {return {};}
  });
  const setMonitor=useCallback((id:string,value:boolean)=>setMonitors(old=>({...old,[id]:value})),[]);
  useEffect(()=>{try {localStorage.setItem('thinking-circuits.monitor.v1',JSON.stringify(monitors));} catch {/* Optional storage. */}},[monitors]);
  const [docks,setDocks]=useState<Record<string,Partial<DockPreference>>>(()=>{
    const pref=readPreferences();
    const migrated=Object.fromEntries(Object.entries(pref?.modes ?? {}).filter(([,mode])=>mode==='operator').map(([id])=>[id,{open:true}]));
    const saved=Object.fromEntries(Object.entries(pref?.docks ?? {}).map(([id,d])=>[id,{
      ...d,mode: (d.mode as string)==='follow' ? 'operate' : (d.mode as string)==='selected' ? 'node' : d.mode
    }]));
    return {...migrated,...saved};
  });
  const setDock=useCallback((id:string,patch:Partial<DockPreference>)=>setDocks(old=>({...old,[id]:{...old[id],...patch}})),[]);
  const [ready,setReady]=useState(false);
  const [activeRun,setActiveRun]=useState<ActiveRun|null>(null);
  const [probing,setProbing]=useState(false);
  const [statuses,setStatuses]=useState<Record<string,SaveState>>({});
  const [library,setLibrary]=useState(false);
  const [templates,setTemplates]=useState(false);
  const [cards,setCards]=useState<WorkflowCard[]>([]);
  const [libraryError,setLibraryError]=useState('');
  const [libraryLoading,setLibraryLoading]=useState(true);
  const operation=useRef(false);
  const [notice,setNotice]=useState('');
  const [working,setWorking]=useState(false);
  const editors=useRef(new Map<string,EditorHandle>());
  const clipboard=useRef<GraphClipboard['current']>(undefined);
  const shell=useRef<HTMLDivElement>(null);
  const [strip,setStrip]=useState<HTMLDivElement|null>(null);
  const [overflow,setOverflow]=useState(false);
  const [tabMenu,setTabMenu]=useState(false);
  const [emptyDialog,setEmptyDialog]=useState<'providers'|'prompts'|'knowledge'>();
  const [providers,setProviders]=useState<Provider[]>([]);
  const [exampleDescriptions,setExampleDescriptions]=useState<Record<string,WorkflowDescription|undefined>>({});
  const loadProviders=useCallback(async()=>setProviders(await api<Provider[]>('/providers')),[]);
  const runGeneration=useRef(0);

  useEffect(()=>{
    let alive=true;
    void api<{id:string;description?:WorkflowDescription}[]>('/example-catalog').then(items=>{
      if(alive) setExampleDescriptions(Object.fromEntries(items.map(i=>[i.id,i.description])));
    }).catch(()=>{/* Example names remain available. */});
    void api<WorkflowCard[]>('/workflow-library').then(async cs=>{
      const pref=readPreferences(), valid=new Set(cs.map(r=>r.id));
      const open=pref ? pref.tabs.filter(id=>valid.has(id)) : cs[0] ? [cs[0].id] : [];
      const rs=await Promise.all(open.map(id=>api<WorkflowRecord>('/workflows/'+id)));
      if(!alive) return;
      setCards(cs);setRecords(rs);setTabs(open);setActive(pref?.active && open.includes(pref.active) ? pref.active : open[0]);
      setReady(true);setLibraryLoading(false);
    }).catch(e=>{if(alive) {setLibraryError(message(e));setNotice(message(e));setReady(true);setLibraryLoading(false);}});
    return ()=>{alive=false;};
  },[]);
  useEffect(()=>{
    if(ready) try {localStorage.setItem(storageKey,JSON.stringify({tabs,active,docks}));} catch { /* Optional browser storage. */ }
  },[tabs,active,docks,ready]);
  useEffect(()=>{
    if(!ready) return;
    let alive=true, timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      const generation=runGeneration.current;
      try {
        const state=await api<{run:ActiveRun|null;probing:boolean}>('/execution/active');
        if(alive && generation===runGeneration.current) {setActiveRun(state.run);setProbing(state.probing);}
      } catch { /* The editor remains usable during a temporary connection failure. */ }
      if(alive) timer=setTimeout(()=>void poll(),1000);
    };
    void poll();return ()=>{alive=false;clearTimeout(timer);};
  },[ready]);
  useEffect(()=>{
    const el=shell.current?.querySelector<HTMLElement>('.workspace-tab-strip [aria-selected="true"]');
    el?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[active,tabs]);
  useEffect(()=>{
    const el=strip;if(!el) return;
    const measure=()=>setOverflow(el.scrollWidth>el.clientWidth+1);
    const observer=new ResizeObserver(measure);observer.observe(el);measure();
    return ()=>observer.disconnect();
  },[strip,tabs,records,active]);
  const updateCard=useCallback((c:WorkflowCard)=>setCards(old=>old.some(x=>x.id===c.id)?old.map(x=>x.id===c.id?c:x):[...old,c]),[]);
  const refreshCard=useCallback(async(id:string)=>{
    const c=await api<WorkflowCard>('/workflow-library/'+id);updateCard(c);
  },[updateCard]);
  const reloadLibrary=useCallback(async()=>{
    setLibraryLoading(true);setLibraryError('');
    try {setCards(await api<WorkflowCard[]>('/workflow-library'));}
    catch(e){setLibraryError(message(e));} finally {setLibraryLoading(false);}
  },[]);
  const markOpened=useCallback((id:string)=>{
    void api<WorkflowCard>('/workflow-library/'+id,'PATCH',{opened:true}).then(updateCard).catch(()=>{});
  },[updateCard]);
  const saved=useCallback((r:WorkflowRecord)=>{
    setRecords(old=>old.map(x=>x.id===r.id ? r : x));
    void refreshCard(r.id).catch(()=>{});
  },[refreshCard]);
  const opened=useCallback((r:WorkflowRecord)=>{
    setRecords(old=>old.some(x=>x.id===r.id) ? old.map(x=>x.id===r.id ? r : x) : [...old,r]);
    setTabs(old=>old.includes(r.id) ? old : [...old,r.id]);setActive(r.id);setLibrary(false);setTemplates(false);
    markOpened(r.id);
  },[markOpened]);
  const statusChanged=useCallback((id:string,state:SaveState)=>setStatuses(old=>old[id]===state ? old : {...old,[id]:state}),[]);
  const finished=useCallback((r:Run)=>{runGeneration.current++;setActiveRun(current=>current?.id===r.id ? null : current);},[]);
  const started=useCallback((r:Run)=>{runGeneration.current++;setActiveRun(['queued','running','waiting_for_human'].includes(r.status) ? r : null);},[]);

  async function closeTab(id:string) {
    if(working) return;
    setWorking(true);
    try {
      if(!await editors.current.get(id)?.flush()) {setNotice('Resolve the save error before closing this tab.');return;}
      const index=tabs.indexOf(id), remaining=tabs.filter(t=>t!==id);
      setTabs(remaining);if(active===id) setActive(remaining[Math.min(index,remaining.length-1)]);
    } catch(e) {setNotice(message(e));} finally {setWorking(false);}
  }
  async function create(example?:string) {
    if(operation.current) return;
    operation.current=true;setWorking(true);setNotice('');
    try {
      const r=example
        ? await api<WorkflowRecord>('/workflow-templates/'+example+'/instantiate','POST',{})
        : await api<WorkflowRecord>('/workflows','POST',{graph:blank('Untitled circuit'),uniqueName:true});
      opened(r);
    } catch(e) {setNotice(message(e));} finally {operation.current=false;setWorking(false);}
  }
  const openNew=()=>{void create();};
  const openTemplates=()=>{setTemplates(true);};
  async function getCurrent(id:string) {
    return tabs.includes(id) ? await editors.current.get(id)?.flush() : await api<WorkflowRecord>('/workflows/'+id);
  }
  async function openExisting(id:string) {
    if(tabs.includes(id)) {setActive(id);setLibrary(false);markOpened(id);return;}
    try {opened(await api<WorkflowRecord>('/workflows/'+id));} catch(e) {setNotice(message(e));}
  }
  async function duplicate(id:string) {
    if(working) return;setWorking(true);
    try {
      const r=await getCurrent(id);if(!r) return;
      const copy=await api<WorkflowRecord>('/workflows/'+id+'/duplicate','POST',{revision:r.revision,name:r.definition.name,allocateName:true,unbound:true});
      opened(copy);
      setNotice('Duplicated without pins or execution history.');
    } catch(e) {setNotice(message(e));} finally {setWorking(false);}
  }
  async function remove(id:string) {
    if(working || activeRun?.workflowId===id) return;
    const label=cards.find(r=>r.id===id)?.name ?? 'this workflow';
    if(!window.confirm('Delete “'+label+'” and its local runs, artifacts and pins? This cannot be undone.')) return;
    setWorking(true);
    try {
      const r=await getCurrent(id);if(!r) return;
      await api('/workflows/'+id,'DELETE',{revision:r.revision});
      const index=tabs.indexOf(id), remaining=tabs.filter(t=>t!==id);
      setRecords(old=>old.filter(x=>x.id!==id));setCards(old=>old.filter(x=>x.id!==id));setTabs(remaining);
      if(active===id) setActive(remaining[Math.min(index,remaining.length-1)]);
    } catch(e) {setNotice(message(e));} finally {setWorking(false);}
  }
  const tabBar=<div className="workspace-tabs">
    <span className="shell-brand"><span className="brand-icon" aria-hidden="true"><img src="/brand/mark.svg" alt=""/></span><strong>SMYS Circuits</strong></span>
    <button className="new-circuit" onClick={openNew} title="New circuit"><Icon name="plus" size={15}/> New</button>
    <div ref={setStrip} className="workspace-tab-strip" role="tablist" aria-label="Open workflows">
      {tabs.map(id=>{
        const r=records.find(x=>x.id===id);if(!r) return null;
        return <div key={id} className={'workspace-tab '+(active===id?'current':'')}>
          <button role="tab" aria-label={r.definition.name} aria-description={'Save status '+(statuses[id] ?? 'saved')}
            data-workflow-id={id} aria-selected={active===id} tabIndex={active===id ? 0 : -1} onClick={()=>{setActive(id);setLibrary(false);markOpened(id);}}
            onKeyDown={e=>{
              if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
              e.preventDefault();
              const next=e.key==='Home' ? tabs[0] : e.key==='End' ? tabs.at(-1) :
                tabs[(tabs.indexOf(id)+(e.key==='ArrowRight' ? 1 : -1)+tabs.length)%tabs.length];
              if(next) {
                setActive(next);setLibrary(false);markOpened(next);
                requestAnimationFrame(()=>shell.current?.querySelector<HTMLElement>('.document-editor.visible [data-workflow-id="'+CSS.escape(next)+'"][role=tab]')?.focus());
              }
            }}>
            {activeRun?.workflowId===id && <i className={activeRun.status==='waiting_for_human'?'tab-waiting':'tab-running'} title={activeRun.status==='waiting_for_human'?'Waiting for human':'Execution active'}/>}{r.definition.name}
            {statuses[id] && statuses[id]!=='saved' && <span className={'tab-save '+statuses[id]} title={statuses[id]} aria-label={'Save '+statuses[id]}>{statuses[id]==='failed' || statuses[id]==='conflict' ? '!' : '•'}</span>}
          </button>
          <button className="tab-close" aria-label={'Close '+r.definition.name} onClick={()=>void closeTab(id)}>×</button>
        </div>;
      })}
    </div>
    {overflow && <div className="tab-overflow"><button aria-label="Open tab list" aria-expanded={tabMenu} onClick={()=>setTabMenu(v=>!v)}><Icon name="chevron" size={16}/></button>
      {tabMenu && <div className="shell-menu">{tabs.map(id=><button key={id} onClick={()=>{setActive(id);setTabMenu(false);setLibrary(false);markOpened(id);}}>
        {activeRun?.workflowId===id && '● '}{records.find(r=>r.id===id)?.definition.name}</button>)}</div>}</div>}
    {activeRun && activeRun.workflowId!==active && <button className="background-run" onClick={()=>void openExisting(activeRun.workflowId)}>{activeRun.status==='waiting_for_human'?'● Waiting for human':'● Background run'}</button>}
    {probing && <span className="background-run">Provider probe active</span>}
  </div>;
  return <div className="workspace-shell" ref={shell}>
    {!ready && <div className="loading">{notice || 'Loading workspace…'}</div>}
    {tabs.map(id=>{
      const r=records.find(x=>x.id===id);if(!r) return null;
      return <div key={id} className={'document-editor '+(active===id?'visible':'hidden')} inert={active!==id} aria-hidden={active!==id ? true : undefined}>
        <ReactFlowProvider><Bench initial={r} active={active===id} activeRun={activeRun} probing={probing} monitor={monitors[id]===true} onMonitor={setMonitor} dock={{...defaultDock,...docks[id]}} onDock={setDock}
          onSaved={saved} onOpen={opened} onNew={openNew} onWorkflows={()=>setLibrary(true)} onTemplates={openTemplates} workflowLibrary={library} onRunStarted={started} onRunFinished={finished}
          tabBar={active===id?tabBar:null} onStatus={statusChanged} clipboard={clipboard} editorRef={handle=>{if(handle) editors.current.set(id,handle);else editors.current.delete(id);}}/>
        </ReactFlowProvider>
      </div>;
    })}
    {ready && !tabs.length && <div className="bench">
      {tabBar}<div className="empty-shell">
        <WorkspaceRail items={[
          {label:'Workflows',icon:'folder',active:library,action:()=>setLibrary(true)},
          {label:'Templates',icon:'book',action:openTemplates},
          {label:'Nodes',icon:'cube',accessible:'Components',disabled:true,action:()=>{}},
          {label:'Prompts',icon:'book',action:()=>setEmptyDialog('prompts')},
          {label:'Knowledge',icon:'layers',active:emptyDialog==='knowledge',action:()=>setEmptyDialog(old=>old==='knowledge'?undefined:'knowledge')},
          {label:'Models',icon:'model',accessible:'Providers',action:()=>{void loadProviders().then(()=>setEmptyDialog('providers')).catch(e=>setNotice(message(e)));}},
          {label:'History',icon:'history',disabled:true,action:()=>{}},
          {label:'Operator',icon:'panel',accessible:'Toggle operator dock',disabled:true,action:()=>{}}
        ]}/>
        <div className="empty-workspace"><p>No workflows open.</p><button onClick={()=>setLibrary(true)}>Open workflow library</button><button onClick={openNew}>New circuit</button></div>
      </div>
    </div>}
    {emptyDialog==='knowledge' && <KnowledgeLibrary onClose={()=>setEmptyDialog(undefined)}
      onOpenWorkflow={w=>{setEmptyDialog(undefined);void openExisting(w.id);}}/>}
    {emptyDialog==='prompts' && <PromptLibraryDialog onClose={()=>setEmptyDialog(undefined)}/>}
    {emptyDialog==='providers' && <ProvidersDialog providers={providers} onClose={()=>setEmptyDialog(undefined)}
      onChange={async()=>{await loadProviders();}}/>}
    <WorkflowLibraryView visible={library} cards={cards} loading={libraryLoading} error={libraryError}
      tabs={tabs} busy={working} retry={()=>void reloadLibrary()} open={id=>void openExisting(id)}
      favorite={(id,value)=>{void api<WorkflowCard>('/workflow-library/'+id,'PATCH',{favorite:value}).then(updateCard).catch(e=>setNotice(message(e)));}}
      edit={async(id,title,description)=>{
        if(working || !title) return false;
        setWorking(true);
        try {
          const editor=editors.current.get(id);
          let r:WorkflowRecord|undefined;
          if(cards.find(c=>c.id===id)?.name===title) {
            updateCard(await api<WorkflowCard>('/workflow-library/'+id,'PATCH',{description}));
            return true;
          }
          if(editor) r=await editor.rename(title);
          else {
            const current=await api<WorkflowRecord>('/workflows/'+id);
            r=current.definition.name===title ? current : await api<WorkflowRecord>('/workflows/'+id,'PUT',
              {revision:current.revision,graph:{...current.definition,name:title}});
          }
          if(!r) return false;
          saved(r);
          updateCard(await api<WorkflowCard>('/workflow-library/'+id,'PATCH',{description}));
          return true;
        } catch(e) {setNotice(message(e));return false;} finally {setWorking(false);}
      }}
      duplicate={id=>void duplicate(id)} remove={id=>void remove(id)} create={openNew}
      templates={openTemplates} close={()=>setLibrary(false)}/>
    {templates && <div className="modal-backdrop"><section className="dialog template-dialog" role="dialog" aria-label="Templates">
      <h2>Templates</h2><p className="example-intro">Create an editable circuit from an example.</p>
      <ExampleList catalog={exampleDescriptions} choose={id=>void create(id)} working={working} newDialog/>
      <div className="example-list"><strong>Diagnostics</strong><button disabled={working} onClick={()=>void create(diagnostic[0])}>{diagnostic[1]} example</button></div>
      <div className="actions"><button onClick={()=>setTemplates(false)}>Close</button></div>
    </section></div>}
    {notice && <div className="toast" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss workspace message">×</button></div>}
  </div>;
}

import {WorkspaceNavigation} from '../../features/workspace-navigation/index.tsx';
import {KnowledgeLibrary} from '../../features/knowledge/index.tsx';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import type { ActiveRun, Run, Workflow, WorkflowCard, WorkflowRecord } from '@circuits/contracts';
import type { GraphClipboard } from '../../features/graph-clipboard/index.ts';
import { api, message } from '../../shared/api.ts';
import { Bench } from './editor.tsx';
import {TemplateGallery} from '../../features/template-gallery/index.tsx';
import type {TemplateSelection} from '../../features/template-gallery/index.tsx';
import type { SaveState } from '../../features/workflow-persistence/index.ts';
import {WorkspaceRail,type RailMode} from '../../features/workspace-shell/index.tsx';
import {useSettings} from '../../shared/settings-state/index.ts';
import {PromptLibraryDialog} from '../../features/prompt-library/index.tsx';
import {ChatLibrary} from '../../features/chat-workspace/index.tsx';
import {CollectionProvider} from '../../shared/chat-collection/context-collection.tsx';
import type {ConversationTarget} from '../../shared/conversation-target.ts';

export type EditorHandle={flush:()=>Promise<WorkflowRecord|undefined>;rename:(name:string)=>Promise<WorkflowRecord|undefined>};
export type EditorProps={
  railMode:RailMode;setRailMode:(mode:RailMode)=>void;initial:WorkflowRecord; active:boolean; activeRun:ActiveRun|null; probing:boolean;
  onSaved:(r:WorkflowRecord)=>void; onOpen:(r:WorkflowRecord)=>void; onNew:()=>void;
  onWorkflows:()=>void; onTemplates:()=>void; workflowLibrary:boolean; templatesOpen:boolean;
  onRunStarted:(r:Run)=>void; onRunFinished:(r:Run)=>void; tabBar:React.ReactNode;
  onStatus:(id:string,state:SaveState)=>void; clipboard:GraphClipboard; editorRef:(handle:EditorHandle|null)=>void;
  monitor:boolean;onMonitor:(id:string,value:boolean)=>void;
  dock:DockPreference;onDock:(id:string,patch:Partial<DockPreference>)=>void;
  onChats:()=>void;onOpenChat:(id:string)=>void;chatRequest:number;onChatClosed:(id:string)=>void;
  onSideChat:(id:string,subject?:string)=>void;sideSubject?:string;sideMode?:boolean;
  onChatRenamed:(id:string,name:string)=>void;
  onNewChat:(workflowId:string)=>void;onChatSource:(id:string,runId:string|undefined,eventId:string)=>void;
  conversationTarget?:ConversationTarget;
};
const storageKey='thinking-circuits.workspace.v1';
import type {DockPreference} from '../../features/operator-workspace/index.tsx';
export const defaultDock:DockPreference={open:false,width:420,maximized:false,mode:'operate'};
type Preferences={tabs:string[];active?:string;modes?:Record<string,'editor'|'operator'>;docks?:Record<string,Partial<DockPreference>>;chats?:string[]};
function readPreferences():Preferences|undefined {
  try {
    const raw=JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Preferences|null;
    if(raw && Array.isArray(raw.tabs) && raw.tabs.every(id=>typeof id==='string'))
      return {tabs:[...new Set(raw.tabs)],active:raw.active,modes:raw.modes,docks:raw.docks,chats:raw.chats};
  } catch { /* Storage may be unavailable. */ }
}
const blank=(name:string):Workflow=>({formatVersion:1,name,nodes:[],edges:[],bindings:[],viewport:{x:0,y:0,zoom:1}});

export function Workspace() {
  return <CollectionProvider><WorkspaceContent/></CollectionProvider>;
}
function WorkspaceContent() {
  const settings=useSettings();
  const [railMode,setRailMode]=useState<RailMode>(()=>{
    try {const saved=localStorage.getItem('smys.sidebar.v1');return saved==='compact' || saved==='hidden' ? saved : 'expanded';}
    catch {return 'expanded';}
  });
  useEffect(()=>{try {localStorage.setItem('smys.sidebar.v1',railMode);} catch {/* Optional storage. */}},[railMode]);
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
  const [activeRuns,setActiveRuns]=useState<(ActiveRun & {workspaceId?:string})[]>([]);
  const activeRun=activeRuns[0] ?? null;
  const [editorVersions,setEditorVersions]=useState<Record<string,number>>({});
  const [probing,setProbing]=useState(false);
  const [statuses,setStatuses]=useState<Record<string,SaveState>>({});
  const [library,setLibrary]=useState(false);
  const [templates,setTemplates]=useState(false);
  const [chatLibrary,setChatLibrary]=useState(false);
  const [navRevision,setNavRevision]=useState(0);
  const refreshNav=useCallback(()=>setNavRevision(n=>n+1),[]);
  const [chatViews,setChatViews]=useState<Record<string,number>>(()=>Object.fromEntries((readPreferences()?.chats ?? []).map(id=>[id,1])));
  const [targets,setTargets]=useState<Record<string,ConversationTarget>>({});
  const targetSequence=useRef(0);
  const chatRequestSequence=useRef(1);
  const [side,setSide]=useState<{id:string;subject?:string}>();
  const sideRef=useRef(side);sideRef.current=side;
  const closeSide=useCallback(()=>{
    const old=sideRef.current;
    if(old) {
      setTabs(t=>t.filter(id=>id!==old.id));
      setRecords(rs=>rs.filter(r=>r.id!==old.id));
      setSide(undefined);
    }
  },[]);
  const requestChat=useCallback((id:string)=>{
    const request=++chatRequestSequence.current;
    setChatViews(old=>({...old,[id]:request}));refreshNav();
  },[refreshNav]);
  const closeChat=useCallback((id:string)=>{
    setChatViews(old=>{const next={...old};delete next[id];return next;});
  },[]);
  const [cards,setCards]=useState<WorkflowCard[]>([]);
  const operation=useRef(false);
  const creationRequest=useRef<{signature:string;id:string}|undefined>(undefined);
  const [notice,setNotice]=useState('');
  const [templateError,setTemplateError]=useState<{id:string;message:string}>();
  const [working,setWorking]=useState(false);
  const editors=useRef(new Map<string,EditorHandle>());
  const clipboard=useRef<GraphClipboard['current']>(undefined);
  const shell=useRef<HTMLDivElement>(null);
  const [emptyDialog,setEmptyDialog]=useState<'prompts'|'knowledge'>();
  const runGeneration=useRef(0);

  useEffect(()=>{
    let alive=true;
    void api<WorkflowCard[]>('/workflow-library').then(async cs=>{
      const chats=await api<{id:string}[]>('/chats');
      const pref=readPreferences(), valid=new Set([...cs.map(r=>r.id),...chats.map(r=>r.id)]);
      const open=pref ? pref.tabs.filter(id=>valid.has(id)) : cs[0] ? [cs[0].id] : [];
      const rs=await Promise.all(open.map(id=>api<WorkflowRecord>('/workflows/'+id)));
      if(!alive) return;
      setCards(cs);setRecords(rs);setTabs(open);setActive(pref?.active && open.includes(pref.active) ? pref.active : open[0]);
      setReady(true);
    }).catch(e=>{if(alive) {setNotice(message(e));setReady(true);}});
    return ()=>{alive=false;};
  },[]);
  useLayoutEffect(()=>{
    if(ready) try {localStorage.setItem(storageKey,JSON.stringify({tabs,active,docks,chats:Object.keys(chatViews)}));} catch { /* Optional browser storage. */ }
  },[tabs,active,docks,chatViews,ready]);
  useEffect(()=>{
    if(!ready) return;
    let alive=true, timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      const generation=runGeneration.current;
      try {
        const state=await api<{run:ActiveRun|null;runs:(ActiveRun & {workspaceId?:string})[];probing:boolean}>('/execution/active');
        if(alive && generation===runGeneration.current) {setActiveRuns(state.runs);setProbing(state.probing);}
      } catch { /* The editor remains usable during a temporary connection failure. */ }
      if(alive) timer=setTimeout(()=>void poll(),1000);
    };
    void poll();return ()=>{alive=false;clearTimeout(timer);};
  },[ready]);
  useEffect(()=>{
    const el=shell.current?.querySelector<HTMLElement>('.workspace-tab-strip [aria-selected="true"]');
    el?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[active,tabs]);
  const updateCard=useCallback((c:WorkflowCard)=>setCards(old=>old.some(x=>x.id===c.id)?old.map(x=>x.id===c.id?c:x):[...old,c]),[]);
  const refreshCard=useCallback(async(id:string)=>{
    const c=await api<WorkflowCard>('/workflow-library/'+id);updateCard(c);
  },[updateCard]);
  const markOpened=useCallback((id:string)=>{
    void api<WorkflowCard>('/workflow-library/'+id,'PATCH',{opened:true}).then(updateCard).catch(()=>{});
  },[updateCard]);
  const saved=useCallback((r:WorkflowRecord)=>{
    setRecords(old=>old.map(x=>x.id===r.id ? r : x));
    void refreshCard(r.id).catch(()=>{});refreshNav();
  },[refreshCard,refreshNav]);
  const opened=useCallback((r:WorkflowRecord)=>{
    setRecords(old=>old.some(x=>x.id===r.id) ? old.map(x=>x.id===r.id ? r : x) : [...old,r]);
    setTabs(old=>old.includes(r.id) ? old : [...old,r.id]);setActive(r.id);setLibrary(false);setTemplates(false);
    markOpened(r.id);
  },[markOpened]);
  const statusChanged=useCallback((id:string,state:SaveState)=>setStatuses(old=>old[id]===state ? old : {...old,[id]:state}),[]);
  const finished=useCallback((r:Run)=>{runGeneration.current++;setActiveRuns(current=>current.filter(x=>x.id!==r.id));},[]);
  const started=useCallback((r:Run & {workspaceId?:string})=>{runGeneration.current++;setActiveRuns(current=>['queued','running','waiting_for_human'].includes(r.status) ? [r,...current.filter(x=>x.id!==r.id)] : current.filter(x=>x.id!==r.id));},[]);

  async function create(example?:string,selection:TemplateSelection={},enterChat=false) {
    if(operation.current) return;
    operation.current=true;setWorking(true);setNotice('');setTemplateError(undefined);
    try {
      const signature=JSON.stringify([example,selection]);
      if(example && creationRequest.current?.signature!==signature) creationRequest.current={signature,id:crypto.randomUUID()};
      const r=example
        ? await api<WorkflowRecord>('/workflow-templates/'+example+'/instantiate','POST',{...selection,requestId:creationRequest.current!.id})
        : await api<WorkflowRecord>('/workflows','POST',{graph:blank('Untitled circuit'),uniqueName:true});
      creationRequest.current=undefined;if(!enterChat) {opened(r);refreshNav();}
      if(enterChat) {const chat=await api<WorkflowRecord>('/chats/'+r.id+'/workspace');opened(chat);setChatLibrary(false);requestChat(chat.id);}
    } catch(e) {if(example) setTemplateError({id:example,message:message(e)});else setNotice(message(e));} finally {operation.current=false;setWorking(false);}
  }
  const openNew=()=>{void create();};
  const openTemplates=()=>{setTemplateError(undefined);setLibrary(false);setTemplates(true);};
  const openWorkflows=()=>{setTemplates(false);setLibrary(true);};
  async function openExisting(id:string) {
    if(tabs.includes(id)) {setActive(id);setLibrary(false);setTemplates(false);markOpened(id);return;}
    try {opened(await api<WorkflowRecord>('/workflows/'+id));} catch(e) {setNotice(message(e));}
  }
  async function openChat(id:string) {
    if(sideRef.current) {
      if(id===sideRef.current.id) {
        setSide(undefined);setTabs(old=>old.includes(id)?old:[...old,id]);setActive(id);requestChat(id);setChatLibrary(false);return;
      }
      closeSide();
    }
    if(tabs.includes(id)) {setActive(id);setLibrary(false);requestChat(id);setChatLibrary(false);return;}
    try {const chat=await api<WorkflowRecord>('/chats/'+id+'/workspace');opened(chat);requestChat(chat.id);setChatLibrary(false);} catch(e) {setNotice(message(e));}
  }
  function openChatSource(id:string,runId:string|undefined,eventId:string) {
    const request=++targetSequence.current;
    setTargets(old=>({...old,[id]:{runId,eventId,request}}));
    void openChat(id);
  }
  async function openSideChat(id:string,subject?:string) {
    try {
      const chat=await api<WorkflowRecord>('/chats/'+id+'/workspace');
      if(sideRef.current && sideRef.current.id!==id) closeSide();
      setRecords(old=>old.some(r=>r.id===id)?old.map(r=>r.id===id?chat:r):[...old,chat]);
      setTabs(old=>old.includes(id)?old:[...old,id]);setSide({id,subject});
    } catch(e) {setNotice(message(e));}
  }
  async function createChat(workflowId?:string) {
    if(!workflowId) {await create('chat-reconstructed',{},true);return;}
    if(operation.current) return;
    operation.current=true;setWorking(true);
    try {
      const chat=await api<WorkflowRecord>('/chats','POST',{workflowId});
      opened(chat);requestChat(chat.id);setChatLibrary(false);
    } catch(e) {setNotice(message(e));} finally {operation.current=false;setWorking(false);}
  }
  async function adoptChat(id:string,revision:number) {
    setWorking(true);
    try {
      if(editors.current.has(id) && !await editors.current.get(id)!.flush()) return;
      const chat=await api<WorkflowRecord>('/chats/'+id+'/adopt','POST',{revision});
      setEditorVersions(old=>({...old,[id]:(old[id] ?? 0)+1}));
      opened(chat);requestChat(id);setChatLibrary(false);
    } catch(e) {setNotice(message(e));} finally {setWorking(false);}
  }
  async function duplicate(id:string) {
    if(working) return;setWorking(true);
    try {
      const r=editors.current.has(id) ? await editors.current.get(id)!.flush() : await api<WorkflowRecord>('/workflows/'+id);if(!r) return;
      const copy=await api<WorkflowRecord>('/workflows/'+id+'/duplicate','POST',{revision:r.revision,name:r.definition.name,allocateName:true,unbound:true});
      opened(copy);refreshNav();
      setNotice('Duplicated without pins or execution history.');
    } catch(e) {setNotice(message(e));} finally {setWorking(false);}
  }
  async function remove(id:string) {
    if(working || activeRuns.some(r=>(r.conversationId===id || (r.workspaceId ?? (!r.conversationId?r.workflowId:undefined))===id))) return;
    const label=cards.find(r=>r.id===id)?.name ?? 'this workflow';
    if(!window.confirm('Delete “'+label+'” and its local runs, artifacts and pins? This cannot be undone.')) return;
    setWorking(true);
    try {
      const r=editors.current.has(id) ? await editors.current.get(id)!.flush() : await api<WorkflowRecord>('/workflows/'+id);if(!r) return;
      await api('/workflows/'+id,'DELETE',{revision:r.revision});
      const index=tabs.indexOf(id), remaining=tabs.filter(t=>t!==id);
      setRecords(old=>old.filter(x=>x.id!==id));setCards(old=>old.filter(x=>x.id!==id));setTabs(remaining);
      if(active===id) setActive(remaining[Math.min(index,remaining.length-1)]);
      refreshNav();
    } catch(e) {setNotice(message(e));} finally {setWorking(false);}
  }
  const tabBar=<div className="workspace-tabs workspace-heading">
    <button className="sidebar-control" aria-label={railMode==='hidden'?'Show sidebar':'Hide sidebar'}
      onClick={()=>setRailMode(railMode==='hidden'?'expanded':'hidden')}><span>☰</span></button>
    <div className="shell-brand"><span className="brand-icon"><img src="/brand/mark.svg" alt=""/></span><strong>SMYS Circuits</strong></div>
    <strong>{records.find(r=>r.id===active)?.definition.name ?? 'Workspace'}</strong>
    {activeRun && <span className="background-run">{activeRun.status.replaceAll('_',' ')}</span>}
    {probing && <span>Provider probe active</span>}
    {active && statuses[active] && statuses[active]!=='saved' && <span>Save · {statuses[active]}</span>}
  </div>;
  return <div className={'workspace-shell'+(side?' has-side-chat':'')} data-rail={railMode} ref={shell}>
    <WorkspaceNavigation visible={library} close={()=>setLibrary(false)} cards={cards}
      favorite={(id,value)=>{void api<WorkflowCard>('/workflow-library/'+id,'PATCH',{favorite:value}).then(updateCard).catch(e=>setNotice(message(e)));}}
      editDetails={async(id,name,description)=>{
        try {
          const editor=editors.current.get(id);
          if(editor) {if(!await editor.rename(name)) return false;}
          else {
            const w=await api<WorkflowRecord>('/workflows/'+id);
            if(w.definition.name!==name) await api('/workflows/'+id,'PUT',{revision:w.revision,graph:{...w.definition,name}});
          }
          updateCard(await api<WorkflowCard>('/workflow-library/'+id,'PATCH',{description}));
          refreshNav();return true;
        } catch(e) {setNotice(message(e));return false;}
      }}
      duplicate={id=>void duplicate(id)} remove={id=>void remove(id)} refresh={navRevision} active={active} openChat={id=>void openChat(id)}
      openGraph={id=>void openExisting(id)} renamed={async(id,chat)=>{
        const editor=editors.current.get(id);
        if(!editor) return;
        if(!await editor.flush()) {setNotice('Resolve the save error before refreshing this editor.');return;}
        const r=await api<WorkflowRecord>(chat?'/chats/'+id+'/workspace':'/workflows/'+id);
        setRecords(old=>old.map(x=>x.id===id?r:x));
        setEditorVersions(old=>({...old,[id]:(old[id] ?? 0)+1}));
      }} deleted={ids=>{
        const remaining=tabs.filter(id=>!ids.includes(id));
        setTabs(remaining);setRecords(old=>old.filter(r=>!ids.includes(r.id)));
        setChatViews(old=>Object.fromEntries(Object.entries(old).filter(([id])=>!ids.includes(id))));
        if(active && ids.includes(active)) setActive(remaining[0]);
      }} newChat={id=>void createChat(id)} newGraph={()=>{openNew();refreshNav();}}/>
    {!ready && <div className="loading">{notice || 'Loading workspace…'}</div>}
    {tabs.map(id=>{
      const r=records.find(x=>x.id===id);if(!r) return null;
      const isSide=side?.id===id,visible=active===id || isSide;
      return <div key={id} className={'document-editor '+(isSide?'side-chat-editor':visible?'visible':'hidden')} inert={!visible || library || templates} aria-hidden={!visible || library || templates ? true : undefined}>
        <ReactFlowProvider key={editorVersions[id] ?? 0}><Bench railMode={railMode} setRailMode={setRailMode} initial={r} active={visible} activeRun={(()=>{const own=activeRuns.find(x=>(x.conversationId===id || (x.workspaceId ?? (!x.conversationId?x.workflowId:undefined))===id));const a=own ?? activeRuns.find(x=>!x.conversationId);return a?{...a,workflowId:own?id:a.workflowId}:null;})()} probing={probing} monitor={monitors[id]===true} onMonitor={setMonitor} dock={{...defaultDock,...docks[id]}} onDock={setDock}
          onSaved={saved} onOpen={opened} onNew={openNew} onWorkflows={openWorkflows} onTemplates={openTemplates} workflowLibrary={library} templatesOpen={templates} onRunStarted={r=>started({...r,workspaceId:id})} onRunFinished={finished}
          onChats={()=>setChatLibrary(true)} onOpenChat={id=>void openChat(id)} chatRequest={isSide?1:chatViews[id] ?? 0} onChatClosed={isSide?closeSide:closeChat}
          onSideChat={(id,subject)=>void openSideChat(id,subject)} sideMode={isSide} sideSubject={isSide?side?.subject:undefined}
          onNewChat={id=>void createChat(id)} onChatSource={openChatSource} conversationTarget={targets[id]}
          onChatRenamed={(chatId,name)=>{setRecords(old=>old.map(r=>r.id===chatId?{...r,definition:{...r.definition,name}}:r));refreshNav();}}
          tabBar={active===id?tabBar:null} onStatus={statusChanged} clipboard={clipboard} editorRef={handle=>{if(handle) editors.current.set(id,handle);else editors.current.delete(id);}}/>
        </ReactFlowProvider>
      </div>;
    })}
    {ready && !tabs.length && <div className="bench">
      {tabBar}<div className="empty-shell">
        <WorkspaceRail mode={railMode} change={setRailMode} items={[
          {label:'Workflows',icon:'folder',active:library,action:openWorkflows},
          {label:'Templates',icon:'book',active:templates,action:openTemplates},
          {label:'Nodes',icon:'cube',accessible:'Components',disabled:true,action:()=>{}},
          {label:'Prompts',icon:'book',action:()=>setEmptyDialog('prompts')},
          {label:'Knowledge',icon:'layers',active:emptyDialog==='knowledge',action:()=>setEmptyDialog(old=>old==='knowledge'?undefined:'knowledge')},
          {label:'Models',icon:'model',accessible:'Providers',action:()=>settings.open('models')},
          {label:'History',icon:'history',disabled:true,action:()=>{}},
          {label:'Operator',icon:'panel',accessible:'Toggle operator dock',disabled:true,action:()=>{}},
          {label:'Settings',icon:'settings',action:()=>settings.open()}
        ]}/>
        <div className="empty-workspace"><p>No workflows open.</p><button onClick={openWorkflows}>Open workflow library</button><button onClick={openNew}>New circuit</button></div>
      </div>
    </div>}
    {emptyDialog==='knowledge' && <KnowledgeLibrary onClose={()=>setEmptyDialog(undefined)}
      onOpenWorkflow={w=>{setEmptyDialog(undefined);void openExisting(w.id);}}/>}
    {emptyDialog==='prompts' && <PromptLibraryDialog onClose={()=>setEmptyDialog(undefined)}/>}
    {chatLibrary && <ChatLibrary workspaceId={active} close={()=>setChatLibrary(false)} busy={working}
      open={id=>void openChat(id)} create={id=>void createChat(id)} adopt={(id,revision)=>void adoptChat(id,revision)}/>}
    <TemplateGallery visible={templates} close={()=>setTemplates(false)} busy={working} creationError={templateError}
      use={(id,selection)=>void create(id,selection)}/>
    {notice && <div className="toast" role="status">{notice}<button onClick={()=>setNotice('')} aria-label="Dismiss workspace message">×</button></div>}
  </div>;
}

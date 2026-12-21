import {useEffect,useState,useRef} from 'react';
import {Icon} from '../../shared/icons.tsx';
import {createPortal} from 'react-dom';
import {contextCapacity,chatSearchSchema,supportsModelTools,researchQuerySchema} from '@circuits/contracts';
import {chatResearchBranch,isModelResearchChat} from '@circuits/contracts/conversation-graph';
import type {ChatMaterial,Context,HumanProfile,LocalTextFile,Provider,Run,Workflow} from '@circuits/contracts';
import {useHumanDrafts} from '../../entities/human-interaction/index.tsx';
import {conversationProjection} from '../../entities/conversation/index.tsx';
import type {ConversationEdit} from '../../entities/conversation/index.tsx';
import {ContextUsageView,RequestEvidence} from '../../entities/inference-metrics/index.tsx';
import {useSettings} from '../../shared/settings-state/index.ts';
import {api,message} from '../../shared/api.ts';
import {BraveSettingsDialog,researchStatus,searchDestination} from '../../shared/research-settings.tsx';
import type {ChatSearch} from '@circuits/contracts';
import type {DocumentVersion} from '../../shared/markdown-artifacts/index.tsx';
import {chatDocuments,previewChatContext} from './chat-context.ts';
import {ChatKnowledgePicker} from './chat-context-controls.tsx';
import type {useChatPreferences} from './chat-context-controls.tsx';
import {ChatContextMeter,compactTokens} from './chat-context-panel.tsx';
import './chat-context.css';

export function DailyChatComposer({chatKey,graph,run,runs,providers,bindings,context,contextHost,material,initialPassage,editing,cancelEdit,selectProvider,openArtifact,disabled,send,end,stop}:{
  chatKey:string;graph:Workflow;run?:Run;runs:Run[];providers:Provider[];bindings:Record<string,string>;
  contextHost:HTMLElement|null;
  material?:ChatMaterial;initialPassage?:string;editing?:ConversationEdit;cancelEdit:()=>void;
  selectProvider:(id?:string)=>Promise<void>;openArtifact?:(id:string)=>void;
  context:ReturnType<typeof useChatPreferences>;disabled:boolean;send:(text:string,retry?:boolean,editId?:string,search?:import('@circuits/contracts').ChatSearch,modelResearch?:import('@circuits/contracts').ModelResearchControl)=>Promise<void>;end?:()=>Promise<void>;stop?:()=>void}) {
  const drafts=useHumanDrafts(),settings=useSettings();
  const key=chatKey+'/daily-chat',value=drafts.values[key] ?? '';
  const [sending,setSending]=useState(false),[error,setError]=useState(''),[inspect,setInspect]=useState(false);
  const branch=chatResearchBranch(graph),modelResearch=isModelResearchChat(graph);
  const [researchMode,setResearchMode]=useState<'auto'|'off'|'manual'>('auto');
  const [manualQuery,setManualQuery]=useState(''),[manualDomain,setManualDomain]=useState(''),[manualAfter,setManualAfter]=useState(''),[manualBefore,setManualBefore]=useState('');
  const [modelSearchReady,setModelSearchReady]=useState<boolean>();
  const [filters,setFilters]=useState<Partial<Record<'domain'|'after'|'before'|'limit'|'maxPages',string>>>({});
  const [expanded,setExpanded]=useState(false),[search,setSearch]=useState(()=>!!branch && (run ? !!run.scope?.chatSearch : branch.enabled.config.value===true));
  const [searchProvider,setSearchProvider]=useState<'default'|'brave'|'searxng'>(()=>branch?.search.config.provider==='brave' || branch?.search.config.provider==='searxng' ? branch.search.config.provider : 'default');
  const [searchInfo,setSearchInfo]=useState<import('@circuits/contracts').ResearchStatus>();
  const [researchState,setResearchState]=useState<'loading'|'ready'|'missing'|'unavailable'>('loading');
  const [configure,setConfigure]=useState(false),[configuredForRun,setConfiguredForRun]=useState<string>();
  const [lastOptions,setLastOptions]=useState<ChatSearch>();
  const [pendingSearch,setPendingSearch]=useState<{text:string;options:ChatSearch;retry:boolean;editId?:string}>();
  const inferred={limit:5,maxPages:3} as ChatSearch;
  const searchConfig=branch?.search.config;
  const effective={...inferred,
    ...(!inferred.domain && typeof searchConfig?.domain==='string' && searchConfig.domain?{domain:searchConfig.domain}:{}),
    ...(!inferred.after && typeof searchConfig?.after==='string' && searchConfig.after?{after:searchConfig.after}:{}),
    ...(!inferred.before && typeof searchConfig?.before==='string' && searchConfig.before?{before:searchConfig.before}:{}),
    ...(typeof searchConfig?.limit==='number'?{limit:searchConfig.limit}:{}),
    ...(typeof branch?.inspect.config.maxPages==='number'?{maxPages:branch.inspect.config.maxPages}:{}),...(searchProvider!=='default'?{provider:searchProvider}:{}),
    ...(filters.domain!==undefined?{domain:filters.domain || undefined}:{}),
    ...(filters.after!==undefined?{after:filters.after || undefined}:{}),
    ...(filters.before!==undefined?{before:filters.before || undefined}:{}),
    ...(filters.limit!==undefined?{limit:Number(filters.limit)}:{}),
    ...(filters.maxPages!==undefined?{maxPages:Number(filters.maxPages)}:{})};
  const failedResearch=run?.status==='failed' && configuredForRun!==run.id ? run.attempts.find(a=>a.status==='failed' && a.diagnostic?.code?.startsWith('WEB_'))?.diagnostic?.code : undefined;
  useEffect(()=>{
    if(!search && failedResearch!=='WEB_KEY' && failedResearch!=='WEB_SETUP') return;
    let active=true;
    const refresh=()=>{
      void researchStatus().then(v=>{if(active){setSearchInfo(v);setResearchState(searchDestination(v,searchProvider==='default'?undefined:searchProvider).configured?'ready':'missing');}})
        .catch(()=>{if(active)setResearchState('unavailable');});
    };
    refresh();window.addEventListener('smys-research-settings-changed',refresh);
    return ()=>{active=false;window.removeEventListener('smys-research-settings-changed',refresh);};
  },[search,failedResearch,searchProvider]);
  const [profiles,setProfiles]=useState<HumanProfile[]>([]),[files,setFiles]=useState<LocalTextFile[]>([]);
  const [documents,setDocuments]=useState<Context>([]),[resourceError,setResourceError]=useState('');
  const [ready,setReady]=useState(false),[reveal,setReveal]=useState(false);
  const lock=useRef(false);
  const previousDraft=useRef<string|undefined>(undefined),editRef=useRef<ConversationEdit|undefined>(undefined);
  const inputRef=useRef<HTMLTextAreaElement>(null);
  const passageSeeded=useRef(false);
  useEffect(()=>{
    if(!initialPassage || passageSeeded.current) return;
    passageSeeded.current=true;
    if(!value && !run) drafts.set(key,'Discuss this passage:\n'+initialPassage.split('\n').map(line=>'> '+line).join('\n')+'\n\n');
  },[initialPassage,value,run,drafts,key]);
  useEffect(()=>{
    if(editing && editRef.current!==editing) {
      if(previousDraft.current===undefined) previousDraft.current=value;
      editRef.current=editing;drafts.set(key,editing.text);inputRef.current?.focus();
    }
  },[editing,key,value,drafts]);
  const selected=context.prefs.knowledge;
  const selectionKey=JSON.stringify(selected);
  useEffect(()=>{
    if(!inspect && !selected.length) {setDocuments([]);setReady(true);setResourceError('');return;}
    let active=true;if(selected.length) setReady(false);setResourceError('');
    void Promise.all([api<HumanProfile[]>('/knowledge/profiles'),api<LocalTextFile[]>('/knowledge/files')]).then(async([p,f])=>{
      if(active) {setProfiles(p);setFiles(f);}
      const sources=context.prefs.knowledge;
      const artifacts=await Promise.all(sources.flatMap(s=>s.kind==='artifact'?
        [api<DocumentVersion>('/markdown-artifacts/'+s.artifactId+'/version?revision='+s.revision)]:[]));
      const docs=await chatDocuments(sources,p,f,artifacts);
      if(active) {setProfiles(p);setFiles(f);setDocuments(docs);setReady(true);}
    }).catch(e=>{if(active) {setResourceError(message(e));setReady(false);}});
    return ()=>{active=false;};
  },[inspect,selectionKey,selected.length]);
  const projection=conversationProjection(graph,run,'viewer',material && (!run || material.pendingIds.length)?material:undefined),last=projection.state?.events.at(-1);
  const editIndex=editing?projection.state?.events.findIndex(e=>e.id===editing.id):undefined;
  const previewState=editing && projection.state && editIndex!==undefined && editIndex>=0
    ? {...projection.state,events:projection.state.events.slice(0,editIndex)} : projection.state;
  const model=graph.nodes.find(n=>n.id==='model-assistant');
  const provider=providers.find(p=>p.id===bindings[String(model?.config.profileAlias ?? '')]) ?? providers.find(p=>p.isDefault);
  const binding=bindings[String(model?.config.profileAlias ?? '')];
  useEffect(()=>{
    if(!modelResearch) return;
    let active=true;
    const refresh=()=>{void researchStatus().then(v=>{if(active)setModelSearchReady(searchDestination(v).configured);})
      .catch(()=>{if(active)setModelSearchReady(false);});};
    refresh();window.addEventListener('smys-research-settings-changed',refresh);
    return ()=>{active=false;window.removeEventListener('smys-research-settings-changed',refresh);};
  },[modelResearch]);

  const partial=editing?undefined:run?.attempts.findLast(a=>a.id===context.prefs.partial && a.nodeId==='model-assistant')?.partial;
  const preview=ready ? previewChatContext(graph,previewState,value,provider,projection.privateState,settings.record.overrides,
    context.prefs.excluded,documents,partial) : undefined;
  const usage=preview?.usage,capacity=usage?contextCapacity(usage):{};
  const lastCall=run?.attempts.findLast(a=>['model-assistant','research-next','research-final'].includes(a.nodeId) && !!a.request) ??
    runs.flatMap(r=>r.attempts.filter(a=>['model-assistant','research-next','research-final'].includes(a.nodeId) && !!a.request).reverse())[0];
  const retryable=!!last && last.sender==='human' && !!run && ['failed','cancelled','interrupted'].includes(run.status);
  async function deliver(text:string,retry:boolean,editId:string|undefined,options?:ChatSearch) {
    lock.current=true;setSending(true);setError('');
    try {
      let control:import('@circuits/contracts').ModelResearchControl|undefined;
      if(modelResearch) {
        if(researchMode==='manual' && !modelSearchReady) throw new Error('Configure search before sending a manual search.');
        if(researchMode==='off' || !modelSearchReady || (researchMode==='auto' && !supportsModelTools(provider?.dialect))) control={mode:'off'};
        else if(researchMode==='manual') {
          const q=researchQuerySchema.safeParse({query:manualQuery, ...(manualDomain?{domain:manualDomain}:{}),
            ...(manualAfter?{after:manualAfter}:{}),...(manualBefore?{before:manualBefore}:{})});
          if(!q.success) throw new Error('Check the manual search query and filters.');
          control={mode:'manual',query:q.data};
        }
      }
      await send(text,retry,editId,options,control);
      setLastOptions(options);
      setPendingSearch(undefined);
      if(!retry) drafts.set(key,editing?(previousDraft.current ?? ''):'');
      if(editing) {previousDraft.current=undefined;editRef.current=undefined;}
    } catch(e) {setError(message(e));}
    finally {lock.current=false;setSending(false);}
  }
  async function submit(retry=false) {
    const text=retry ? last?.content : value;
    if(!text?.trim() || disabled || lock.current || !ready) return;
    const options=branch ? (retry ? run?.scope?.chatSearch : search?effective:undefined) : undefined;
    if(options && !chatSearchSchema.safeParse(options).success) {setError('Check the search domain, dates and limits.');return;}
    if(options) {
      lock.current=true;setSending(true);setError('');
      try {
        const status=await researchStatus();
        setSearchInfo(status);
        const available=searchDestination(status,options.provider).configured;
        setResearchState(available?'ready':'missing');
        if(!available) {setPendingSearch({text,options,retry,editId:editing?.id});return;}
      } catch {
        setResearchState('unavailable');setPendingSearch({text,options,retry,editId:editing?.id});return;
      } finally {lock.current=false;setSending(false);}
    }
    await deliver(text,retry,editing?.id,options);
  }
  async function continueSearch() {
    if(!pendingSearch || lock.current || disabled) return;
    const pending=pendingSearch;
    lock.current=true;setSending(true);
    try {
      const status=await researchStatus();
      setSearchInfo(status);
      const available=searchDestination(status,pending.options.provider).configured;
      setResearchState(available?'ready':'missing');
      if(!available) return;
    } catch {setResearchState('unavailable');return;}
    finally {lock.current=false;setSending(false);}
    await deliver(pending.text,pending.retry,pending.editId,pending.options);
  }
  function discardEdit() {
    drafts.set(key,previousDraft.current ?? '');previousDraft.current=undefined;editRef.current=undefined;cancelEdit();
  }
  async function endSession() {
    if(!end || lock.current) return;
    lock.current=true;setSending(true);setError('');
    try {await end();} catch(e) {setError(message(e));}
    finally {lock.current=false;setSending(false);}
  }
  async function changeProvider(id:string) {
    setError('');setSending(true);
    try {await selectProvider(id || undefined);} catch(e) {setError(message(e));} finally {setSending(false);}
  }
  const sensitive=projection.privateState || documents.some(d=>d.sensitivity==='private');
  return <section className="conversation-composer" aria-label="Human interaction">
    {run?.status==='cancelled' && <p role="status">Generation stopped. You can send a follow-up.</p>}
    {editing && <div className="chat-edit-banner"><span>{editing.mode==='edit'?'Editing message':'Regenerating response'} · Later messages will remain in the previous run.</span>
      <button onClick={discardEdit}>Cancel edit</button></div>}
    <div className={'composer-input '+(expanded?'composer-expanded':'')}>
      <textarea ref={inputRef} aria-label="Message" placeholder="Write a message…" rows={2} maxLength={200000} value={value}
        disabled={sending} onChange={e=>{setPendingSearch(undefined);drafts.set(key,e.target.value);}} onKeyDown={e=>{
          if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode!==229) {
            e.preventDefault();if(!e.repeat) void submit();
          }
        }}/>
      <button className="expand-composer" aria-label={expanded?'Collapse message input':'Expand message input'}
        title={expanded?'Collapse message input':'Expand message input'} aria-expanded={expanded}
        onClick={()=>{setExpanded(v=>!v);requestAnimationFrame(()=>inputRef.current?.focus({preventScroll:true}));}}>
        <Icon name={expanded?'minus':'expand'} size={17}/>
      </button>
      {stop ? <button className="stop" onClick={stop}>Stop</button> :
        <button className="human-primary" disabled={disabled || sending || !value.trim() || !ready} onClick={()=>void submit()}>{sending?'Sending…':editing?.mode==='regenerate'?'Regenerate':editing?'Send edit':'Send'}</button>}
    </div>
    <div className="chat-context-bar">
      {modelResearch && <details className="search-options chat-research-controls">
        <summary>Research · {researchMode==='off' || !modelSearchReady?'Off':researchMode==='manual'?'Manual':!supportsModelTools(provider?.dialect)?'Manual only':'Auto'}</summary>
        <div className="search-popover">
          <label>Research mode<select value={researchMode} onChange={e=>setResearchMode(e.target.value as typeof researchMode)}>
            <option value="auto">Model chooses</option><option value="off">Off</option><option value="manual">Manual search</option>
          </select></label>
          {!supportsModelTools(provider?.dialect) && <small>This provider dialect has no enabled tool calling. Use manual search or select an LM Studio or OpenAI dialect.</small>}
          {modelSearchReady===false && <><small>Search is not configured. Messages will be sent without research.</small>
            <button onClick={()=>setConfigure(true)}>Configure search</button></>}
          {researchMode==='manual' && <>
            <label>Search query<input value={manualQuery} onChange={e=>setManualQuery(e.target.value)} maxLength={1000}/></label>
            <label>Domain<input value={manualDomain} onChange={e=>setManualDomain(e.target.value)}/></label>
            <label>From<input type="date" value={manualAfter} onChange={e=>setManualAfter(e.target.value)}/></label>
            <label>Until<input type="date" value={manualBefore} onChange={e=>setManualBefore(e.target.value)}/></label>
          </>}
          <small>Search and page limits are set on the graph nodes.</small>
        </div>
      </details>}
      {branch && <div className="chat-research-controls">
        <label><input type="checkbox" checked={search} disabled={disabled || sending} onChange={e=>{setSearch(e.target.checked);setPendingSearch(undefined);}}/> Web research</label>
        {search && <details className="search-options"><summary>Search settings</summary>
          <div className="search-popover">
            <label>Provider <select aria-label="Chat search provider" value={searchProvider} onChange={e=>{
              setSearchProvider(e.target.value as typeof searchProvider);setPendingSearch(undefined);
            }}><option value="default">Application default</option><option value="brave">Brave</option><option value="searxng">SearXNG</option></select></label>
            {(['domain','after','before','limit','maxPages'] as const).map(key=><label key={key}>
              {{domain:'Domain',after:'From',before:'Until',limit:'Result limit',maxPages:'Pages to inspect'}[key]}
              <input type={key==='after' || key==='before'?'date':key==='limit' || key==='maxPages'?'number':'text'}
                min={key==='limit' || key==='maxPages'?1:undefined} max={key==='limit'?20:key==='maxPages'?8:undefined}
                value={filters[key] ?? String(effective[key] ?? '')}
                onChange={e=>setFilters(f=>({...f,[key]:e.target.value}))}/>
            </label>)}
            <button onClick={()=>setFilters({})}>Reset filters</button>
            {searchInfo && <small>Destination · {searchDestination(searchInfo,searchProvider==='default'?undefined:searchProvider).endpoint || 'Not configured'}</small>}
          </div>
        </details>}
      </div>}
      {branch && search && <small className="active-search-filters">{(!value.trim() ? lastOptions ?? effective : effective).domain ?? 'All sites'} · {(!value.trim() ? lastOptions ?? effective : effective).after ?? 'Any date'} – {(!value.trim() ? lastOptions ?? effective : effective).before ?? 'Any date'} · {(!value.trim() ? lastOptions ?? effective : effective).maxPages} pages</small>}
      <button className="chat-context-trigger" onClick={()=>{setInspect(v=>!v);setReveal(false);}} aria-label="Context" aria-expanded={inspect}>
        <i className="context-indicator" aria-hidden="true" style={{'--usage':(usage?.windowTokens ? Math.min(100,100*usage.estimatedTokens/usage.windowTokens) : 0)+'%'} as React.CSSProperties}/>
        {usage ? '~'+compactTokens(usage.estimatedTokens)+' / '+(usage.windowTokens===undefined?'Unknown limit':compactTokens(usage.windowTokens)+' tokens')+
          (capacity.remaining===undefined?'':' · ~'+compactTokens(capacity.remaining)+' available') : 'Context · Unknown'}
        <span>Context ▸</span>
      </button>
      <select className="conversation-model-select" aria-label="Conversation model" value={binding ?? ''} disabled={disabled || sending || !!stop}
        onChange={e=>void changeProvider(e.target.value)}>
        <option value="">Application default</option>
        {providers.filter(p=>p.trusted || p.id===binding).map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
      </select>
      {retryable && !editing && <button disabled={disabled || sending || !ready} onClick={()=>void submit(true)}>Retry last message</button>}
      {end && <details className="composer-menu"><summary>Session actions</summary><button disabled={sending} onClick={()=>void endSession()}>End session</button></details>}
    </div>
    {(search && (researchState==='missing' || researchState==='unavailable') || failedResearch==='WEB_KEY' || failedResearch==='WEB_SETUP') &&
      <div className="settings-note research-setup" role="status">
        {!failedResearch && <p>{researchState==='unavailable'?'Cannot check Brave settings. Check the local connection and retry.':
          searchProvider==='searxng' || searchInfo?.provider==='searxng' && searchProvider==='default' ? 'Configure and test SearXNG before research can start.' : 'Brave Search needs an API key before research can start.'}</p>}
        <button disabled={sending} onClick={()=>setConfigure(true)}>{searchProvider==='searxng' || searchInfo?.provider==='searxng' && searchProvider==='default'?'Configure search':'Configure Brave'}</button>
        {researchState==='unavailable' && <button onClick={()=>void researchStatus().then(v=>{setSearchInfo(v);setResearchState(searchDestination(v,searchProvider==='default'?undefined:searchProvider).configured?'ready':'missing');}).catch(()=>setResearchState('unavailable'))}>Check again</button>}
      </div>}
    {pendingSearch && researchState==='ready' && <div className="settings-note" role="status">
      <p>Search is configured. Your message and research filters are ready.</p>
      <button className="primary" disabled={sending || disabled} onClick={()=>void continueSearch()}>Continue sending</button>
    </div>}
    {configure && <BraveSettingsDialog close={()=>setConfigure(false)} configured={()=>{
      setSearchProvider('default');setResearchState('ready');setConfiguredForRun(run?.id);setConfigure(false);
      setPendingSearch(p=>p?{...p,options:{...p.options,provider:undefined}}:p);
    }}/>}
    {inspect && contextHost && createPortal(<div className="chat-context-panel" role="dialog" aria-label="Context">
        <header className="context-panel-header"><h2>Context</h2><button aria-label="Close Context" onClick={()=>setInspect(false)}>×</button></header>
        <label className="chat-model-select">Chat model
          <select aria-label="Chat model" title={provider ? provider.alias+' · '+provider.model : 'Application default'} value={binding ?? ''} disabled={disabled || sending || !!stop} onChange={e=>void changeProvider(e.target.value)}>
            <option value="">Application default{providers.find(p=>p.isDefault)?' · '+providers.find(p=>p.isDefault)!.alias:' · Not set'}</option>
            {providers.filter(p=>p.trusted || p.id===binding).map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
          </select>
        </label>
        {provider && <small className="chat-model-description" title={provider.model+' · '+(binding?'Chat binding':'Application default')}>{provider.model} · {binding?'Chat binding':'Application default'}</small>}
        <ChatContextMeter usage={usage}/>
        {!ready && <p role="status">Loading selected Knowledge…</p>}
        {usage && <details><summary>Next request token breakdown</summary>
          <ContextUsageView expanded attempt={{nodeId:'model-assistant',status:'queued',inputs:{},contextUsage:usage}}/></details>}
        {lastCall && <><h3>Previous request</h3>
          <p>Provider input usage · {lastCall.metrics?.usage?.input===undefined?'Unknown':lastCall.metrics.usage.input.toLocaleString()+' tokens'}</p>
          {lastCall.metrics?.usage?.input===undefined && <small>The provider did not report input tokens.</small>}
          <details><summary>Previous request details</summary><ContextUsageView expanded attempt={lastCall}/></details>
          <RequestEvidence key={lastCall.id ?? lastCall.nodeId} attempt={lastCall}/></>}
        <details><summary>Conversation messages</summary>
        <ul>{previewState?.events.map(e=><li key={e.id}>
          {e.sender} · {context.prefs.excluded.includes(e.id)?'Excluded':'Included'}
          {' · '}{e.content.slice(0,100)}
          <button onClick={()=>context.toggle(e.id)}>{context.prefs.excluded.includes(e.id)?'Include':'Exclude'}</button>
        </li>)}</ul></details>
        {!!selected.some(s=>s.kind==='artifact') && <section><h3>Markdown artifacts</h3>
          {selected.map(s=>s.kind==='artifact' && <p key={s.artifactId}>
            {documents.find(d=>d.sourceId==='artifact:'+s.artifactId)?.label ?? s.artifactId} · v{s.revision}
            <button onClick={()=>openArtifact?.(s.artifactId)}>Open document</button>
            <button onClick={()=>void api('/chats/'+chatKey+'/markdown/'+s.artifactId,'DELETE').then(()=>context.update({...context.prefs,
              knowledge:selected.filter(x=>x.kind!=='artifact'||x.artifactId!==s.artifactId)})).catch(e=>setResourceError(message(e)))}>Detach</button>
          </p>)}
        </section>}
        <details><summary>Select Knowledge</summary>
        <ChatKnowledgePicker sources={selected} change={knowledge=>context.update({...context.prefs,knowledge})}
          profiles={profiles} files={files} error={resourceError}/></details>
        {preview && <details><summary>Next provider request</summary>
          {sensitive && !reveal ? <button onClick={()=>setReveal(true)}>Reveal private request</button> :
            <pre>{JSON.stringify(preview.payload,null,2)}</pre>}
        </details>}
      </div>,contextHost)}
    {error && <p role="alert">{error}</p>}
  </section>;
}

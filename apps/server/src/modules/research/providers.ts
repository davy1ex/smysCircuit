import {searchEndpointSchema,searchProviderSchema} from '@circuits/contracts';
import type {ResearchStatus,SearchProvider,SearchConfig} from '@circuits/contracts';
import type {Store} from '../../shared/store.ts';
import {SafeError} from '../../shared/errors.ts';
import {BraveResearchGateway} from './gateway.ts';
import type {ResearchGateway} from './gateway.ts';
import {searchSearxng,checkSearxngReady} from './searxng.ts';

type Saved={provider:SearchProvider;endpoint:string;jsonStatus:ResearchStatus['searxng']['jsonStatus'];message?:string};
const initial:Saved={provider:'brave',endpoint:'',jsonStatus:'untested'};

export class SearchProviders implements ResearchGateway {
  private brave:BraveResearchGateway;
  constructor(private store:Store) {this.brave=new BraveResearchGateway(store);}
  private readSettings():Saved {
    const row=this.store.db.prepare('SELECT body FROM search_settings WHERE id=1').get() as {body:string}|undefined;
    return row?JSON.parse(row.body) as Saved:{...initial};
  }
  private save(value:Saved) {
    this.store.db.prepare('INSERT OR REPLACE INTO search_settings VALUES (1,?)').run(JSON.stringify(value));
  }
  settings():ResearchStatus {
    const saved=this.readSettings(),brave=this.brave.configured();
    const searxng={endpoint:saved.endpoint,configured:!!saved.endpoint && saved.jsonStatus==='available',
      jsonStatus:saved.jsonStatus,...(saved.message?{message:saved.message}:{})};
    return {provider:saved.provider,endpoint:saved.provider==='brave'?'https://api.search.brave.com':saved.endpoint,
      configured:saved.provider==='brave'?brave:searxng.configured,brave:{configured:brave},searxng};
  }
  describe(provider?:SearchProvider) {
    const s=this.settings(),selected=provider ?? s.provider;
    return {provider:selected,endpoint:selected==='brave'?'https://api.search.brave.com':s.searxng.endpoint,
      configured:selected==='brave'?s.brave.configured:s.searxng.configured};
  }
  configured(provider?:SearchProvider) {return this.describe(provider).configured;}
  configureBrave(key:string|null) {
    this.brave.configure(key);
    if(key) this.save({...this.readSettings(),provider:'brave'});
    return this.settings();
  }
  select(provider:SearchProvider,endpoint?:string) {
    const saved=this.readSettings();
    const base=endpoint===undefined?saved.endpoint:searchEndpointSchema.parse(endpoint);
    if(provider==='searxng' && !base) throw new SafeError('WEB_SETUP','Enter a SearXNG base URL first.',422);
    this.save({...((base===saved.endpoint)?saved:{...initial,endpoint:base}),provider});
    return this.settings();
  }
  async testSearxng(signal:AbortSignal) {
    const saved=this.readSettings();
    if(!saved.endpoint) throw new SafeError('WEB_SETUP','Save a SearXNG base URL first.',422);
    try {
      await searchSearxng(saved.endpoint,{query:'SMYS connection test',limit:1},signal);
      this.save({...saved,jsonStatus:'available',message:'JSON API responded successfully.'});
    } catch(e) {
      signal.throwIfAborted();
      const code=e instanceof SafeError?e.code:'';
      this.save({...saved,jsonStatus:code==='WEB_JSON_DISABLED'?'disabled':code==='WEB_JSON_INVALID'?'invalid':'unavailable',
        message:e instanceof SafeError?e.message:'SearXNG connection failed.'});
    }
    return this.settings();
  }
  async checkReady(provider:SearchProvider,signal:AbortSignal) {
    if(provider==='searxng') await checkSearxngReady(this.readSettings().endpoint,signal);
  }
  async search(config:SearchConfig,signal:AbortSignal) {
    const provider=searchProviderSchema.parse(config.provider ?? this.readSettings().provider);
    if(!this.configured(provider)) throw new SafeError('WEB_SETUP','Configure and test '+(provider==='brave'?'Brave Search':'SearXNG')+' before running research.',422);
    return provider==='brave'?this.brave.search(config,signal):searchSearxng(this.readSettings().endpoint,config,signal);
  }
  read(url:string,signal:AbortSignal) {return this.brave.read(url,signal);}
}

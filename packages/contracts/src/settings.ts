import {z} from 'zod';

export type SettingValue=boolean|number|string|null;
export type SettingCategory={id:string;label:string;description:string;order:number};
export type SettingDefinition={
  id:string;category:string;label:string;description:string;scope:'application'|'workflow-default'|'inference-default';
  schema:z.ZodType<SettingValue>;defaultValue:SettingValue;
  editor:{kind:'boolean'|'number'|'text';min?:number;max?:number;step?:number};advanced?:boolean;keywords?:string[];
};
export class SettingsRegistry {
  private categories=new Map<string,SettingCategory>();
  private settings=new Map<string,SettingDefinition>();
  registerCategory(category:SettingCategory) {
    if(this.categories.has(category.id)) throw new Error('Duplicate settings category: '+category.id);
    this.categories.set(category.id,category);return this;
  }
  register(definition:SettingDefinition) {
    if(!this.categories.has(definition.category) || this.settings.has(definition.id)) throw new Error('Invalid setting registration: '+definition.id);
    definition.schema.parse(definition.defaultValue);
    this.settings.set(definition.id,definition);return this;
  }
  listCategories() {return [...this.categories.values()].sort((a,b)=>a.order-b.order);}
  list() {return [...this.settings.values()];}
  get(id:string) {return this.settings.get(id);}
  validate(id:string,value:unknown):SettingValue {
    const definition=this.get(id);
    if(!definition) throw new Error('Unknown setting: '+id);
    return definition.schema.parse(value);
  }
  resolve(overrides:Record<string,SettingValue>,id:string) {
    const definition=this.get(id);
    if(!definition) throw new Error('Unknown setting: '+id);
    return Object.hasOwn(overrides,id)
      ? {value:this.validate(id,overrides[id]),source:'Application preference' as const}
      : {value:definition.defaultValue,source:'Built-in default' as const};
  }
  export(overrides:Record<string,unknown>) {
    return Object.fromEntries(this.list().filter(d=>Object.hasOwn(overrides,d.id)).map(d=>[d.id,this.validate(d.id,overrides[d.id])]));
  }
}

export function createSettingsRegistry() {
  const r=new SettingsRegistry();
  for(const [id,label,description] of [
    ['general','General','Application behavior and accessibility.'],
    ['canvas','Canvas & Editor','Defaults for canvas presentation. Saved workflow views remain independent.'],
    ['models','Models & Providers','Configure local profiles and explicitly trust external destinations.'],
    ['inference','Inference','Fallback sampling values for compatible provider profiles.'],
    ['execution','Execution','Default budgets for workflows without an explicit budget.'],
    ['privacy','Knowledge & Privacy','Control private sources and transfers at their point of use.'],
    ['storage','Storage','Local preference export and storage information.'],
    ['about','About','Application information.']
  ] as const) {
    r.registerCategory({id,label,description,order:r.listCategories().length});
  }
  const bool=(id:string,category:string,label:string,description:string,defaultValue:boolean,advanced=false)=>
    r.register({id,category,label,description,defaultValue,scope:'application',schema:z.boolean(),editor:{kind:'boolean'},advanced});
  bool('general.animations','general','Interface animations','Animate canvas navigation. System reduced-motion preferences still apply.',true);
  bool('canvas.overview','canvas','Show overview map by default','Open the minimap in each canvas until its view is changed locally.',false);
  bool('canvas.follow','canvas','Follow running nodes by default','Opt in to camera following during execution. Manual navigation stops following.',false,true);
  for(const [id,label,description,defaultValue,min,max] of [
    ['execution.maxCalls','Maximum model calls','Maximum calls per workflow run.',20,1,20],
    ['execution.activeSeconds','Active time limit','Seconds of active workflow execution. Human waiting is excluded.',300,1,3600]
  ] as const) r.register({id,category:'execution',label,description,defaultValue,scope:'workflow-default',
    schema:z.number().int().min(min).max(max),editor:{kind:'number',min,max,step:1}});
  for(const [id,label,max] of [['inference.temperature','Temperature',2],['inference.topP','Top P',1]] as const) {
    r.register({id,category:'inference',label,description:'Leave unset to use the provider or model default.',
      defaultValue:null,scope:'inference-default',schema:z.number().min(0).max(max).nullable(),
      editor:{kind:'number',min:0,max,step:0.01}});
  }
  return r;
}
export const settingsRegistry=createSettingsRegistry();
export type SettingsRecord={revision:number;overrides:Record<string,SettingValue>};
export const settingsUpdateSchema=z.object({
  revision:z.number().int().nonnegative(),changes:z.record(z.string(),z.unknown()),reset:z.array(z.string())
}).strict();
export function effectiveBudget(values:Record<string,SettingValue>) {
  return {maxModelCalls:settingsRegistry.resolve(values,'execution.maxCalls').value as number,
    activeSeconds:settingsRegistry.resolve(values,'execution.activeSeconds').value as number};
}
export function defaultSampling(values:Record<string,SettingValue>) {
  const temperature=settingsRegistry.resolve(values,'inference.temperature').value;
  const topP=settingsRegistry.resolve(values,'inference.topP').value;
  return {sampling:{...(typeof temperature==='number'?{temperature}:{}),...(typeof topP==='number'?{top_p:topP}:{})}};
}

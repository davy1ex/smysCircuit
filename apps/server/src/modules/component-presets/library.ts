import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {ComponentPreset} from '@circuits/contracts';
import type {RegistryPort} from '@circuits/component-sdk';
import type {Store} from '../../shared/store.ts';
import {SafeError} from '../../shared/errors.ts';

const createSchema=z.object({name:z.string().trim().min(1).max(100),type:z.string().max(200),version:z.string().max(40),
  config:z.record(z.string(),z.unknown()),fields:z.array(z.string()).min(1).max(30)}).strict();
type Row={id:string;name:string;type:string;version:string;config:string;revision:number};
const dto=(r:Row):ComponentPreset=>({...r,config:JSON.parse(r.config)});
export class ComponentPresets {
  constructor(private store:Store,private registry:RegistryPort) {
    store.db.exec('CREATE TABLE IF NOT EXISTS component_presets (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, version TEXT NOT NULL, config TEXT NOT NULL, revision INTEGER NOT NULL)');
  }
  list() {return (this.store.db.prepare('SELECT * FROM component_presets ORDER BY name,id').all() as Row[]).map(dto);}
  get(id:string) {
    const row=this.store.db.prepare('SELECT * FROM component_presets WHERE id=?').get(id) as Row|undefined;
    if(!row) throw new SafeError('NOT_FOUND','Component preset not found',404);
    return dto(row);
  }
  create(raw:unknown) {
    const data=createSchema.parse(raw);
    const def=this.registry.get(data.type,data.version);
    if(!def) throw new SafeError('COMPONENT','Install and register '+data.type+' @ '+data.version+' before using this preset',422);
    const allowed=def.manifest.presetFields ?? [];
    if(new Set(data.fields).size!==data.fields.length || data.fields.some(k=>!allowed.includes(k) || !Object.hasOwn(data.config,k)))
      throw new SafeError('PRESET','Only explicitly permitted component fields can be saved',422);
    const config=Object.fromEntries(data.fields.map(k=>[k,data.config[k]]));
    const merged={...def.manifest.defaults,...config};
    if(!def.config.safeParse(merged).success) throw new SafeError('PRESET','Preset configuration is invalid for this component',422);
    const id=randomUUID();
    this.store.db.prepare('INSERT INTO component_presets VALUES (?,?,?,?,?,?)').run(id,data.name,data.type,data.version,JSON.stringify(config),1);
    return this.get(id);
  }
  rename(id:string,raw:unknown) {
    const data=z.object({name:z.string().trim().min(1).max(100),revision:z.number().int().positive()}).strict().parse(raw);
    if(this.get(id).revision!==data.revision) throw new SafeError('STALE','Preset changed. Reload before renaming.',409);
    this.store.db.prepare('UPDATE component_presets SET name=?,revision=revision+1 WHERE id=?').run(data.name,id);
    return this.get(id);
  }
  delete(id:string,revision:number) {
    if(this.get(id).revision!==revision) throw new SafeError('STALE','Preset changed. Reload before deleting.',409);
    this.store.db.prepare('DELETE FROM component_presets WHERE id=?').run(id);
  }
}

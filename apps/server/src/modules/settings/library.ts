import {settingsRegistry,settingsUpdateSchema} from '@circuits/contracts';
import type {SettingsRecord,SettingValue} from '@circuits/contracts';
import type {Store} from '../../shared/store.ts';
import {SafeError} from '../../shared/errors.ts';

export class SettingsLibrary {
  constructor(private store:Store) {}
  read():SettingsRecord {
    const row=this.store.db.prepare('SELECT revision,overrides FROM application_settings WHERE id=1').get() as {revision:number;overrides:string};
    const raw=JSON.parse(row.overrides) as Record<string,unknown>;
    return {revision:row.revision,overrides:settingsRegistry.export(raw)};
  }
  update(raw:unknown):SettingsRecord {
    const input=settingsUpdateSchema.parse(raw);
    this.store.transaction(()=>{
      const current=this.read();
      if(current.revision!==input.revision) throw new SafeError('CONFLICT','Settings changed elsewhere. Reload settings before editing.',409);
      const next:Record<string,SettingValue>={...current.overrides};
      for(const [id,value] of Object.entries(input.changes)) {
        const definition=settingsRegistry.get(id);
        if(!definition || !definition.schema.safeParse(value).success) throw new SafeError('SETTING','Invalid setting: '+id,422);
        next[id]=settingsRegistry.validate(id,value);
      }
      for(const id of input.reset) {
        if(!settingsRegistry.get(id)) throw new SafeError('SETTING','Unknown setting: '+id,422);
        delete next[id];
      }
      this.store.db.prepare('UPDATE application_settings SET revision=?,overrides=? WHERE id=1')
        .run(current.revision+1,JSON.stringify(next));
    });
    return this.read();
  }
  export() {
    return {format:'smys-circuits-preferences',version:1,overrides:this.read().overrides};
  }
}

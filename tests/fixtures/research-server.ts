import {resolve} from 'node:path';
import {createApp} from '../../apps/server/src/app/server.ts';
import {SafeError} from '../../apps/server/src/shared/errors.ts';
import {researchFixture} from './research.ts';
let key=()=> '';
let transientCalls=0;
const {app,engine,store}=createApp({directory:process.env.CIRCUITS_DATA_DIR!,webRoot:resolve('dist/web'),researchGateway:{
  ...researchFixture,
  async search(config,signal) {
    if(key()==='transient-key') {
      transientCalls++;
      if(transientCalls===1) throw new SafeError('WEB_RATE','Brave search rate limit reached. Wait before retrying.',429);
      if(transientCalls===2) throw new SafeError('WEB_NETWORK','Network request failed or timed out. Check your connection and try again.',422);
    }
    if(key()==='wrong-key') throw new SafeError('WEB_KEY','Brave rejected the search key. Configure a valid key and retry.',422);
    return researchFixture.search(config,signal);
  }
}});
key=()=>{
  const row=store.db.prepare('SELECT secret FROM research_provider WHERE id=1').get() as {secret:string}|undefined;
  return row?store.decrypt(row.secret,'research-brave','https://api.search.brave.com'):'';
};
await app.listen({host:'127.0.0.1',port:Number(process.env.PORT)});
process.on('SIGTERM',()=>{void (async()=>{await engine.stop();await app.close();process.exit(0);})();});

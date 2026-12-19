import {resolve} from 'node:path';
import {createApp} from '../../apps/server/src/app/server.ts';
import {researchFixture} from './research.ts';
const {app,engine}=createApp({directory:process.env.CIRCUITS_DATA_DIR!,webRoot:resolve('dist/web'),researchGateway:researchFixture});
await app.listen({host:'127.0.0.1',port:Number(process.env.PORT)});
process.on('SIGTERM',()=>{void (async()=>{await engine.stop();await app.close();process.exit(0);})();});

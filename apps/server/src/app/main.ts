import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { createApp } from './server.ts';
const port = Number(process.env.PORT ?? 4317);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const { app, engine } = createApp({
  directory: process.env.CIRCUITS_DATA_DIR ?? resolve(homedir(),'.thinking-circuits'),
  webRoot: resolve('dist/web'),
  devOrigin: process.env.CIRCUITS_DEV === '1' ? 'http://127.0.0.1:5173' : undefined
});
await app.listen({ host:'127.0.0.1', port });
console.log('Thinking Circuits listening on http://127.0.0.1:' + port);
let closing = false;
for (const sig of ['SIGINT','SIGTERM'] as const) process.on(sig, () => {
  if (closing) return;
  closing = true;
  void (async () => {
    if (!engine.waiting) await engine.stop();
    app.server.closeAllConnections();
    await app.close();
    process.exit(0);
  })();
});

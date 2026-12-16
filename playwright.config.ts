import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export default defineConfig({
  testDir:'tests/e2e', workers:1, timeout:30000,
  use:{baseURL:'http://127.0.0.1:4399',viewport:{width:1280,height:800},headless:true,
    launchOptions:existsSync(chrome)?{executablePath:chrome}:{}},
  webServer:{command:'node scripts/e2e-server.mjs',url:'http://127.0.0.1:4399/api/health',reuseExistingServer:false,timeout:30000}
});

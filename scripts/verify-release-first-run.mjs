import { chromium, expect } from '@playwright/test';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Production smoke test. All requests stay on loopback and use disposable data.
const directory = mkdtempSync(join(tmpdir(), 'smys-release-first-run-'));
const reservation = createServer();
await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
const port = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
const base = 'http://127.0.0.1:' + port;
let calls = 0;
const fixture = createHttpServer((req, res) => {
  if (req.url === '/v1/models') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ data: [{ id: 'release-fixture' }] }));
    return;
  }
  if (req.url !== '/v1/chat/completions' || req.method !== 'POST') {
    res.writeHead(404); res.end(); return;
  }
  req.resume();
  req.on('end', () => {
    calls++;
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end('data: ' + JSON.stringify({ choices: [{ delta: { content: 'Fixture answer for release review.' }, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n');
  });
});
await new Promise(resolve => fixture.listen(0, '127.0.0.1', resolve));
let child;
let browser;
async function start() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('CIRCUITS_')));
  child = spawn(process.execPath, ['dist/server.mjs'], {
    env: { ...env, PORT: String(port), CIRCUITS_DATA_DIR: directory },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Startup timeout ' + errors)), 15000);
    child.stdout.on('data', chunk => {
      if (String(chunk).includes('SMYS Circuits listening')) { clearTimeout(timer); resolve(); }
    });
    child.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited ' + code + ' ' + errors)); });
  });
}
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    const ended = once(child, 'exit');
    child.kill('SIGTERM');
    await ended;
  }
}
try {
  await start();
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  browser = await chromium.launch(existsSync(chrome) ? { executablePath: chrome } : {});
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base);
  await page.getByRole('button', { name: 'Providers', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Provider settings' });
  await settings.getByLabel('Connection preset').selectOption('lm');
  await settings.getByLabel('Endpoint base URL').fill('http://127.0.0.1:' + fixture.address().port + '/v1');
  await settings.getByRole('button', { name: 'Discover models' }).click();
  await settings.getByLabel('Discovered models').selectOption('release-fixture');
  await settings.getByRole('button', { name: 'Save profile' }).click();
  await settings.getByRole('button', { name: 'Set as default' }).click();
  await settings.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await page.getByRole('button', { name: 'Inspect Basic Inference' }).waitFor();
  if (process.env.SMYS_CAPTURE_RELEASE === '1') {
    mkdirSync('.data/release-review', { recursive: true });
    await page.screenshot({ path: '.data/release-review/gallery.png' });
  }
  await page.getByRole('button', { name: 'Inspect Basic Inference' }).click();
  await page.getByRole('button', { name: 'Use template' }).click();
  await page.getByRole('region', { name: 'Template gallery' }).waitFor({ state: 'hidden' });
  const editor = page.locator('.document-editor.visible');
  await expect(editor.locator('.react-flow__node')).toHaveCount(3);
  if (process.env.SMYS_CAPTURE_RELEASE === '1') {
    await page.screenshot({ path: '.data/release-review/editor.png' });
  }
  const dock = editor.getByRole('complementary', { name: 'Operator dock' });
  const operate = dock.getByRole('tab', { name: 'Operate' });
  if (!await operate.isVisible()) await editor.getByRole('button', { name: 'Operator dock', exact: true }).click();
  await operate.click();
  await dock.getByRole('textbox', { name: 'Your question' }).fill('Explain an eclipse.');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(editor.getByText('Fixture answer for release review.', { exact: false }).first()).toBeVisible();
  expect(calls).toBe(1);
  const id = await page.locator('[role="tab"][data-workflow-id][aria-selected="true"]').getAttribute('data-workflow-id');
  await stop();
  await start();
  await page.reload();
  await page.getByRole('button', { name: 'Workflows', exact: true }).click();
  const card = page.locator('.workflow-row[data-workflow-id="' + id + '"]');
  await expect(card).toBeVisible();
  await card.locator('.workflow-open').click();
  await expect(page.locator('.document-editor.visible .react-flow__node')).toHaveCount(3);
  expect(calls).toBe(1);
  console.log('PASS production first run, default provider, one fixture inference and restart');
} finally {
  await browser?.close();
  await stop();
  fixture.closeAllConnections();
  await new Promise(resolve => fixture.close(resolve));
  rmSync(directory, { recursive: true, force: true });
}

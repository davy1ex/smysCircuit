import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const output = 'dist/web/licenses';
await mkdir(output, { recursive: true });
await copyFile('LICENSE', join(output, 'SMYS-LICENSE.txt'));
for (const name of await readdir('licenses')) {
  await copyFile(join('licenses', name), join(output, name));
}

// Preserve installed production dependency notices alongside the browser build.
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const inventory = [];
for (const [location, entry] of Object.entries(lock.packages)) {
  if (!location.startsWith('node_modules/') || entry.dev || entry.link) continue;
  let files;
  try { files = await readdir(location, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') continue; throw error; }
  const notices = files.filter(file => file.isFile() && /^(?:licen[cs]e|notice|copying|copyright|ofl)(?:[._-].*)?$/i.test(file.name));
  const destination = join(output, 'npm', location.slice('node_modules/'.length));
  if (notices.length) {
    await mkdir(destination, { recursive: true });
    for (const file of notices) await copyFile(join(location, file.name), join(destination, file.name));
  }
  inventory.push({ package: location, version: entry.version, license: entry.license, notices: notices.map(file => file.name) });
}
await writeFile(join(output, 'npm-inventory.json'), JSON.stringify(inventory, null, 2) + '\n');

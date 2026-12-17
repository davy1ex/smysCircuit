import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

// Rebuild the vector and raster assets from the S-circuit geometry.
const root = new URL('../apps/web/public/', import.meta.url);
const brand = new URL('brand/', root);
await mkdir(brand, {recursive:true});
const geometry = `<g fill="none" stroke="#ae91ff" stroke-linecap="round" stroke-linejoin="round">
  <path d="M26 16H78 M16 26V49Q16 55 22 55H42 M62 55H82Q88 55 88 61V82 M26 92H78" stroke-width="8.4" stroke-linecap="butt"/>
  <g stroke-width="6.4">
    <circle cx="16" cy="16" r="9.6"/><circle cx="88" cy="16" r="9.6"/>
    <circle cx="52" cy="55" r="9.6"/><circle cx="16" cy="92" r="9.6"/><circle cx="88" cy="92" r="9.6"/>
  </g>
</g>`;
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 108">${geometry}</svg>\n`;
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
<rect width="128" height="128" rx="24" fill="#101421"/>
<g transform="translate(22.4 20.8) scale(.8)">${geometry}</g>
</svg>\n`;
// Browser tabs use a transparent background and a darker violet for light tab bars.
const tabTile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
<g transform="translate(12 10) scale(1)">${geometry.replace('#ae91ff','#7040d5').replace('stroke-width="8.4"','stroke-width="9.2"').replace('stroke-width="6.4"','stroke-width="7.5"')}</g>
</svg>`;
await writeFile(new URL('mark.svg', brand), mark);
await writeFile(new URL('favicon.svg', root), tile);

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch(existsSync(chrome) ? {executablePath:chrome} : {});
const images = [];
try {
  const page = await browser.newPage({deviceScaleFactor:1});
  for (const size of [16,32,48,180,192,512]) {
    await page.setViewportSize({width:size,height:size});
    await page.setContent(`<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}svg{display:block;width:100%;height:100%}</style>${tile}`);
    const png = await page.screenshot({omitBackground:true});
    await writeFile(new URL(`brand/icon-${size}.png`, root), png);
  }
  for (const size of [16,32,48]) {
    await page.setViewportSize({width:size,height:size});
    await page.setContent(`<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}svg{display:block;width:100%;height:100%}</style>${tabTile}`);
    const png = await page.screenshot({omitBackground:true});
    images.push({size,png});
    await writeFile(new URL(`favicon-${size}.png`, root), png);
    if (size === 32) await writeFile(new URL('favicon.png', root), png);
  }
} finally { await browser.close(); }

// ICO directory containing PNG-compressed 16, 32 and 48 pixel images.
const icons = images.slice(0,3);
const directory = Buffer.alloc(6 + 16 * icons.length);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(icons.length, 4);
let offset = directory.length;
for (const [index, {size,png}] of icons.entries()) {
  const entry = 6 + index * 16;
  directory[entry] = size;
  directory[entry + 1] = size;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(png.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += png.length;
}
await writeFile(new URL('favicon.ico', root), Buffer.concat([directory,...icons.map(icon=>icon.png)]));

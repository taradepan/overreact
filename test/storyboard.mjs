// Renders a storyboard of one effect over a photo, so the look can be judged without a camera.
//
//   node test/storyboard.mjs <pack id> <photo file> <out.png> [times in ms, comma separated]
//   node test/storyboard.mjs <pack.json inside the project> <photo file> <out.png> [times]
//   A last argument "mirror" draws the effect as your own mirrored preview shows it.
//
// Prints how long a frame takes to draw. The camera runs at 30 fps, so a frame has 33 ms in total
// and tracking takes a good part of that: keep the average draw under 8 ms.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const mirror = args.at(-1) === 'mirror' && args.pop();
const [pack, photo, out, times = ''] = args;
if (!pack || !photo || !out) { console.error('usage: node test/storyboard.mjs <pack id> <photo file> <out.png> [times]'); process.exit(2); }

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (path === '/favicon.ico') return res.writeHead(204).end();
  const file = path === '/__photo' ? resolve(photo) : join(root, path);
  const body = await readFile(file).catch(() => null);
  if (body === null) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' }).end(body);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const which = pack.endsWith('.json') ? `packFile=/${encodeURIComponent(pack)}` : `pack=${encodeURIComponent(pack)}`;
await page.goto(`http://127.0.0.1:${server.address().port}/test/storyboard.html?${which}&src=/__photo&times=${times}${mirror ? '&mirror=1' : ''}`);
await page.waitForFunction(() => window.__storyboard?.done, null, { timeout: 60000 });
const result = await page.evaluate(() => window.__storyboard);
if (!result.error) await page.locator('#sheet').screenshot({ path: out });
await browser.close();
server.close();

if (result.error || errors.length) { console.error(`FAIL ${pack}: ${result.error ?? ''} ${errors.join(' | ')}`); process.exit(1); }
console.log(`${pack}: ${result.frames} frames, draw ${result.avgMs.toFixed(1)} ms average, ${result.maxMs.toFixed(1)} ms worst; hands tracked ${result.hands}, body tracked ${result.body}; saved ${out}`);

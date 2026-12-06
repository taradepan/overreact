// Draws the extension icon and writes it as extension/icons/icon-<size>.png. Run it again after
// changing the drawing below:
//   node scripts/make-icons.mjs
// The drawing is our own: a camera lens with a spark, dark on the popup's yellow. Two flat colours,
// so it stays clear at 16 pixels on a light toolbar and on a dark one.

import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const out = fileURLToPath(new URL('../extension/icons/', import.meta.url));

// The store asks for 16 clear pixels around the 128 pixel icon; the small toolbar sizes fill their square.
const SIZES = [[16, 0], [48, 0], [128, 16]];

const spark = (x, y, r) => `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`;

const svg = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad * 128 / (size - 2 * pad)} ${-pad * 128 / (size - 2 * pad)} ${128 * size / (size - 2 * pad)} ${128 * size / (size - 2 * pad)}">
  <rect width="128" height="128" rx="30" fill="#ffd84d"/>
  <circle cx="56" cy="74" r="29" fill="none" stroke="#17160f" stroke-width="15"/>
  <circle cx="56" cy="74" r="8" fill="#17160f"/>
  <path d="${spark(97, 31, 25)}" fill="#17160f"/>
</svg>`;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const [size, pad] of SIZES) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0">${svg(size, pad)}</body>`);
    await page.screenshot({ path: `${out}icon-${size}.png`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    await page.close();
    console.log(`wrote extension/icons/icon-${size}.png`);
  }
} finally {
  await browser.close();
}

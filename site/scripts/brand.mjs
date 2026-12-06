// Draws the site's icons and its share image. Run it again after changing the drawing or the
// headline:
//   bun run brand
// Writes app/icon.png, app/apple-icon.png, app/opengraph-image.jpg and its alt text.
// The icon is the extension's own drawing (see ../scripts/make-icons.mjs): a lens with a spark.

import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { hero, meta } from "../content/copy.ts";
import { siteConfig } from "../site.config.ts";

const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");

const site = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const dataUrl = (p, type) => `data:${type};base64,${fs.readFileSync(site(p)).toString("base64")}`;

const spark = (x, y, r) =>
  `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`;

// `corner` is the corner radius of the tile in a 128 unit square. Apple rounds the icon itself.
const icon = (size, corner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="${corner}" fill="#ffd84d"/>
  <circle cx="56" cy="74" r="29" fill="none" stroke="#17160f" stroke-width="15"/>
  <circle cx="56" cy="74" r="8" fill="#17160f"/>
  <path d="${spark(97, 31, 25)}" fill="#17160f"/>
</svg>`;

const share = `<!doctype html>
<style>
  @font-face { font-family: Display; src: url(${dataUrl("app/fonts/OverreactDisplay.woff2", "font/woff2")}); font-weight: 400 800; font-stretch: 100% 125%; }
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; background: #0c0c0b; color: #f3efe6; font-family: Display, system-ui, sans-serif; position: relative; overflow: hidden; }
  .mark { position: absolute; left: 72px; top: 64px; display: flex; align-items: center; gap: 10px; font-size: 30px; font-weight: 700; }
  h1 { position: absolute; left: 72px; top: 214px; font-size: 104px; line-height: 1; letter-spacing: -0.015em; font-weight: 500; white-space: nowrap; }
  h1 span, h1 b { display: block; }
  h1 b { font-weight: 800; font-stretch: 125%; color: #ffd84d; }
  .what { position: absolute; left: 72px; bottom: 64px; font: 500 22px/1.4 ui-monospace, Menlo, monospace; color: #a39f95; }
</style>
<div class="mark"><svg width="30" height="30" viewBox="72 6 50 50"><path d="${spark(97, 31, 25)}" fill="#ffd84d"/></svg>${siteConfig.name}</div>
<h1><span>${hero.title[0]}</span><b>${hero.title[1]}</b></h1>
<p class="what">${hero.eyebrow}</p>`;

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const [file, size, corner] of [["app/icon.png", 192, 30], ["app/apple-icon.png", 180, 0]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0">${icon(size, corner)}</body>`);
    await page.screenshot({ path: site(file), omitBackground: true });
    await page.close();
    console.log(`wrote ${file}`);
  }
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(share);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: site("app/opengraph-image.jpg"), type: "jpeg", quality: 90 });
  fs.writeFileSync(site("app/opengraph-image.alt.txt"), meta.shareAlt);
  console.log(`wrote app/opengraph-image.jpg (${Math.round(fs.statSync(site("app/opengraph-image.jpg")).size / 1024)} KB)`);
} finally {
  await browser.close();
}

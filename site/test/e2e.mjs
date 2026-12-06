// Browser checks for the built static site. Run `bun run build` first, then `bun run e2e`.
// Add `--shots <dir>` to also save full-page screenshots.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium } = require("playwright-core");

const OUT = path.resolve(fileURLToPath(new URL("../out/", import.meta.url)));
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png",
  ".woff2": "font/woff2", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml", ".ico": "image/x-icon",
};
const HOST_HEADERS = {
  "Content-Security-Policy": "frame-ancestors 'none'",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
const PAGES = ["/", "/privacy", "/no-such-page"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- static server that behaves like the host ----------
async function resolveFile(urlPath) {
  let p = decodeURIComponent(urlPath);
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  if (p === "/") p = "/index.html";
  else if (!path.extname(p)) p += ".html";
  const full = path.resolve(OUT, "." + p);
  if (full !== OUT && !full.startsWith(OUT + path.sep)) return null; // path traversal
  const stat = await fs.stat(full).catch(() => null);
  return stat?.isFile() ? full : null;
}

function startServer() {
  const server = http.createServer(async (req, res) => {
    let status = 200;
    let file = null;
    try {
      file = await resolveFile(new URL(req.url, "http://x").pathname);
    } catch {}
    if (!file) {
      status = 404;
      file = path.join(OUT, "404.html");
    }
    const body = await fs.readFile(file).catch(() => Buffer.from("not found"));
    const headers = { ...HOST_HEADERS, "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" };
    res.writeHead(status, { ...headers, "Content-Length": body.length });
    res.end(req.method === "HEAD" ? undefined : body);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// ---------- tiny harness ----------
let browser;
let base;
let failures = 0;

async function check(name, fn) {
  let timer;
  try {
    await Promise.race([
      fn(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timed out after 15s")), 15000); }),
    ]);
    console.log(`ok   ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL ${name}: ${String(e.message).split("\n")[0]}`);
  } finally {
    clearTimeout(timer);
  }
}

// Throws one error listing every problem, so a check reports all of them.
function done(problems) {
  if (problems.length) throw new Error(problems.join("; "));
}

async function withPage(opts, fn) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    return await fn(page);
  } finally {
    await ctx.close();
  }
}

const open = (page, urlPath) => page.goto(base + urlPath, { waitUntil: "load", timeout: 10000 });
const onPage = (urlPath, fn, opts = {}) => withPage(opts, async (page) => { await open(page, urlPath); return fn(page); });

// Scroll down in steps so lazy content loads, then wait a moment.
async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.max(200, innerHeight * 0.8);
    for (let y = 0, i = 0; i < 60; y += step, i++) {
      scrollTo({ top: y, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 120));
      if (y + innerHeight >= document.documentElement.scrollHeight) break;
    }
  });
  await sleep(500);
}

// ---------- visit the three pages once for checks 1 to 3 ----------
async function collect() {
  const result = {};
  for (const p of PAGES) {
    result[p] = await withPage({}, async (page) => {
      const v = { foreign: [], csp: [], errors: [], metaCount: 0 };
      page.on("request", (req) => {
        const url = req.url();
        if (url.startsWith("data:") || url.startsWith("blob:")) return;
        if (new URL(url).origin !== base) v.foreign.push(url);
      });
      page.on("console", (m) => {
        const t = m.text();
        if (t.includes("Content Security Policy") || t.includes("Refused to")) v.csp.push(t.slice(0, 120));
      });
      page.on("pageerror", (e) => v.errors.push(e.message));
      await open(page, p);
      await scrollThrough(page);
      v.metaCount = await page.locator('meta[http-equiv="Content-Security-Policy" i]').count();
      return v;
    });
  }
  return result;
}

// ---------- checks ----------
async function runChecks() {
  const visits = await collect().catch((e) => e);
  const eachVisit = (pick, label) => {
    if (visits instanceof Error) throw visits;
    done(PAGES.flatMap((p) => pick(visits[p]).map((x) => `${p} ${label}: ${x}`)));
  };

  await check("1 no third-party requests", () => eachVisit((v) => v.foreign, "request to"));
  await check("2 no content security policy violations", () => {
    eachVisit((v) => v.csp, "console");
    eachVisit((v) => (v.metaCount === 1 ? [] : [`${v.metaCount} CSP meta tags, expected 1`]), "html");
  });
  await check("3 no JavaScript errors", () => eachVisit((v) => v.errors, "pageerror"));

  await check("4 no dead links", async () => {
    const problems = [];
    for (const p of ["/", "/privacy"]) {
      const info = await onPage(p, (page) => page.evaluate(() => {
        const bad = [...document.querySelectorAll('a[href=""], a[href="#"], a:not([href])')].map((a) => a.outerHTML.slice(0, 80));
        const missing = [];
        const internal = new Set();
        for (const a of document.querySelectorAll("a[href]")) {
          const u = new URL(a.href);
          if (u.origin !== location.origin) continue;
          internal.add(u.pathname);
          if (u.pathname === location.pathname && u.hash.length > 1 && !document.getElementById(decodeURIComponent(u.hash.slice(1)))) missing.push(u.hash);
        }
        return { bad, missing, internal: [...internal] };
      }));
      info.bad.forEach((b) => problems.push(`${p} empty link ${b}`));
      info.missing.forEach((h) => problems.push(`${p} ${h} has no element`));
      for (const href of info.internal) {
        const res = await fetch(base + href, { signal: AbortSignal.timeout(5000) });
        if (res.status !== 200) problems.push(`${p} links to ${href} (${res.status})`);
      }
    }
    done(problems);
  });

  await check("5 no cookies or storage", () => onPage("/", async (page) => {
    await scrollThrough(page);
    const s = await page.evaluate(() => ({ cookie: document.cookie, local: localStorage.length, session: sessionStorage.length }));
    const jar = await page.context().cookies();
    done([
      ...(s.cookie !== "" || jar.length ? ["cookies set"] : []),
      ...(s.local ? [`localStorage has ${s.local} keys`] : []),
      ...(s.session ? [`sessionStorage has ${s.session} keys`] : []),
    ]);
  }));

  await check("6 no horizontal scroll", async () => {
    const problems = [];
    await withPage({}, async (page) => {
      for (const p of ["/", "/privacy"]) {
        for (const width of [320, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 900 });
          await open(page, p);
          await sleep(300);
          const r = await page.evaluate(() => {
            const w = innerWidth;
            const wide = [...document.querySelectorAll("body *")]
              .map((el) => ({ el, right: el.getBoundingClientRect().right }))
              .filter((x) => x.right > w + 0.5)
              .sort((a, b) => b.right - a.right).slice(0, 5)
              .map((x) => `${x.el.tagName.toLowerCase()}.${String(x.el.className).slice(0, 40)} right=${Math.round(x.right)}`);
            return { over: document.documentElement.scrollWidth > w, scroll: document.documentElement.scrollWidth, wide };
          });
          if (r.over) problems.push(`${p} at ${width}px scrollWidth ${r.scroll} [${r.wide.join(", ")}]`);
        }
      }
    });
    done(problems);
  });

  await check("7 headings", async () => {
    const problems = [];
    for (const p of PAGES) {
      const levels = await onPage(p, (page) => page.evaluate(() => [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => Number(h.tagName[1]))));
      const h1s = levels.filter((l) => l === 1).length;
      if (h1s !== 1) problems.push(`${p} has ${h1s} h1`);
      if (p === "/") levels.forEach((l, i) => { if (i > 0 && l > levels[i - 1] + 1) problems.push(`/ skips from h${levels[i - 1]} to h${l}`); });
    }
    done(problems);
  });

  await check("8 images", async () => {
    const problems = [];
    for (const p of ["/", "/privacy"]) {
      const bad = await onPage(p, (page) => page.evaluate(() =>
        [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt") || !i.hasAttribute("width") || !i.hasAttribute("height")).map((i) => (i.getAttribute("src") ?? "").slice(0, 60))));
      bad.forEach((src) => problems.push(`${p} img missing alt, width or height: ${src}`));
    }
    done(problems);
  });

  await check("9 content without JavaScript", () => onPage("/", async (page) => {
    const problems = [];
    if (!((await page.locator("h1").first().textContent()) ?? "").trim()) problems.push("h1 is empty");
    const rows = await page.locator("#gestures li").evaluateAll((els) => els.map((li) => li.textContent.trim().length));
    if (rows.length < 4) problems.push(`only ${rows.length} gesture rows, expected a handful`);
    rows.forEach((n, i) => { if (!n) problems.push(`gesture row ${i + 1} has no text`); });
    const answers = await page.locator("#faq details").evaluateAll((ds) => ds.map((d) => {
      const copy = d.cloneNode(true);
      copy.querySelector("summary")?.remove();
      return copy.textContent.trim().length;
    }));
    if (!answers.length) problems.push("no #faq details");
    answers.forEach((n, i) => { if (!n) problems.push(`faq item ${i + 1} has no answer`); });
    done(problems);
  }, { javaScriptEnabled: false }));

  await check("10 install button never dead", () => onPage("/", async (page) => {
    const dead = await page.evaluate(() => [...document.querySelectorAll(".button")].filter((el) => {
      const href = el.getAttribute("href");
      const live = (el.tagName === "A" && href && href.trim() !== "" && href !== "#") || el.tagName === "BUTTON" || el.hasAttribute("data-inactive");
      return !live;
    }).map((el) => el.outerHTML.slice(0, 80)));
    done(dead.map((d) => `dead button ${d}`));
  }));

  await check("11 structured data parses", () => onPage("/", async (page) => {
    const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    if (!scripts.length) throw new Error("no ld+json script");
    const nodes = scripts.flatMap((s) => { const j = JSON.parse(s); return j["@graph"] ?? [j]; });
    const typesOf = (n) => [].concat(n["@type"] ?? []);
    const problems = ["WebSite", "SoftwareApplication", "FAQPage"].filter((t) => !nodes.some((n) => typesOf(n).includes(t))).map((t) => `missing type ${t}`);
    const faq = nodes.find((n) => typesOf(n).includes("FAQPage"));
    const questions = [].concat(faq?.mainEntity ?? []).filter((q) => typesOf(q).includes("Question")).length;
    const details = await page.locator("#faq details").count();
    if (questions !== details) problems.push(`${questions} FAQ questions in data, ${details} #faq details`);
    done(problems);
  }));

  await check("12 robots, sitemap and llms.txt", async () => {
    const problems = [];
    for (const p of ["/robots.txt", "/sitemap.xml", "/llms.txt"]) {
      const res = await fetch(base + p, { signal: AbortSignal.timeout(5000) });
      if (res.status !== 200) problems.push(`${p} returns ${res.status}`);
      else if (p === "/sitemap.xml") {
        const urls = (await res.text()).match(/<loc>/g)?.length ?? 0;
        if (urls !== 2) problems.push(`sitemap lists ${urls} URLs, expected 2`);
      }
    }
    done(problems);
  });

  await check("13 missing page", () => withPage({}, async (page) => {
    const res = await open(page, "/no-such-page");
    const problems = [];
    if (res.status() !== 404) problems.push(`status ${res.status()}, expected 404`);
    if (!(await page.locator("h1").count())) problems.push("no h1");
    done(problems);
  }));
}

// ---------- screenshots ----------
async function takeShots(dir) {
  await fs.mkdir(dir, { recursive: true });
  const shots = [["/", [320, 390, 768, 1440], "home"], ["/privacy", [390, 1440], "privacy"]];
  for (const [p, widths, name] of shots) {
    for (const width of widths) {
      const file = path.join(dir, `${name}-${width}.png`);
      try {
        await withPage({ viewport: { width, height: 900 } }, async (page) => {
          await open(page, p);
          await scrollThrough(page);
          await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
          await sleep(1000);
          await page.screenshot({ path: file, fullPage: true });
        });
        console.log(`shot ${file}`);
      } catch (e) {
        failures++;
        console.log(`FAIL shot ${file}: ${String(e.message).split("\n")[0]}`);
      }
    }
  }
}

// ---------- main ----------
async function main() {
  if (!(await fs.stat(path.join(OUT, "index.html")).catch(() => null))) {
    console.error("out/index.html not found. Run bun run build first.");
    process.exit(1);
  }
  const argv = process.argv.slice(2);
  const shotsAt = argv.indexOf("--shots");
  const shotsDir = shotsAt >= 0 ? argv[shotsAt + 1] : null;
  if (shotsAt >= 0 && !shotsDir) {
    console.error("--shots needs a folder");
    process.exit(1);
  }

  const watchdog = setTimeout(async () => {
    console.error("FAIL watchdog: 4 minutes passed, closing the browser");
    await Promise.race([browser?.close().catch(() => {}), sleep(3000)]);
    process.exit(1);
  }, 4 * 60 * 1000);

  const server = await startServer();
  base = `http://127.0.0.1:${server.address().port}`;
  try {
    browser = await chromium.launch({ channel: "chrome", headless: true });
    await runChecks();
    if (shotsDir) await takeShots(shotsDir);
  } catch (e) {
    failures++;
    console.log(`FAIL harness: ${e.message}`);
  } finally {
    await Promise.race([browser?.close().catch(() => {}), sleep(3000)]);
    server.close();
    clearTimeout(watchdog);
  }
  console.log(failures ? `\n${failures} failed` : "\nall checks passed");
  process.exit(failures ? 1 : 0);
}

main();

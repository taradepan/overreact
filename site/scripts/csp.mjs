// Runs after `next build`. Next's static pages carry small inline scripts, so a strict
// Content-Security-Policy needs each one's hash. This adds the policy to every HTML file
// in out/ as a <meta> tag. Safe to run twice.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
const POLICY_META = /<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*>/i;
const HEAD_OPEN = /<head(?:\s[^>]*)?>/i;
// The policy goes right after the charset tag when there is one: a browser looks for the
// charset in the first 1024 bytes, and a policy with many hashes is longer than that.
const AFTER_HEAD_OPEN = /<head(?:\s[^>]*)?>(?:\s*<meta\s+charset=[^>]*>)?/i;
// Types that run as code. Anything else (ld+json, json, ...) is data, which a policy ignores.
const CODE_TYPES = new Set(["", "text/javascript", "module"]);

export function inlineScriptHashes(html) {
  const hashes = new Set();
  for (const [, attrs, text] of html.matchAll(SCRIPT)) {
    if (/\ssrc\s*=|\ssrc(?=\s|$)/i.test(` ${attrs}`) || text === "") continue;
    const type = /\stype\s*=\s*["']?([^"'\s>]*)/i.exec(` ${attrs}`)?.[1].toLowerCase() ?? "";
    if (!CODE_TYPES.has(type)) continue;
    hashes.add(`'sha256-${createHash("sha256").update(text).digest("base64")}'`);
  }
  return [...hashes];
}

// The one outside service: Cloudflare Web Analytics, which counts visits. Cloudflare adds its
// script to each page as it serves it, so the script is not in out/ and has no hash here.
const ANALYTICS_SCRIPT = "https://static.cloudflareinsights.com";
const ANALYTICS_REPORT = "https://cloudflareinsights.com";

export function policyFor(hashes) {
  return [
    "default-src 'self'",
    `script-src 'self' ${ANALYTICS_SCRIPT} ${hashes.join(" ")}`.trimEnd(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${ANALYTICS_REPORT}`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join("; ");
}

export function withPolicy(html) {
  if (!HEAD_OPEN.test(html)) throw new Error("No <head> tag found: cannot add the Content-Security-Policy meta tag.");
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policyFor(inlineScriptHashes(html))}">`;
  if (POLICY_META.test(html)) return html.replace(POLICY_META, () => meta);
  return html.replace(AFTER_HEAD_OPEN, (open) => open + meta);
}

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith(".html") ? [path] : [];
  });
}

function main() {
  const out = join(process.cwd(), "out");
  if (!existsSync(out)) {
    console.error("csp: out/ does not exist. Run `next build` first.");
    process.exit(1);
  }
  const files = htmlFiles(out);
  if (files.length === 0) {
    console.error("csp: out/ has no HTML files.");
    process.exit(1);
  }
  for (const file of files) {
    const html = readFileSync(file, "utf8");
    writeFileSync(file, withPolicy(html));
    console.log(`csp: ${file.slice(out.length + 1)} (${inlineScriptHashes(html).length} hashes)`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();

// Copies the files the extension needs into dist/extension, ready for "Load unpacked".
//   node scripts/build-extension.mjs [--out=<folder>] [--match=<pattern>]
// --match (used by tests) lets the extension also run on a local test page, and exposes the page
// hook's state to the tests. --out must sit under dist/ or outside the project, because the build
// empties it first.

import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, resolve, relative, isAbsolute } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const out = resolve(arg('out') ?? join(root, 'dist/extension'));
const extraMatch = arg('match');
const stop = (why) => { console.error(`build stopped: ${why}`); process.exit(1); };

// The output folder is deleted first, so it must not be the project, hold the project, or sit
// inside the project anywhere but dist/.
const within = (parent, child) => { const path = relative(parent, child); return path === '' || (!path.startsWith('..') && !isAbsolute(path)); };
if (within(out, root) || (within(root, out) && !within(join(root, 'dist'), out))) stop(`--out ${out} must be outside the project or under dist/`);

// A build that also runs on a test page must never land in the folder people load into Chrome.
if (extraMatch && !arg('out')) stop('--match needs --out, so a test build cannot replace dist/extension');

// The model files must be the ones that were reviewed.
for (const line of readFileSync(join(root, 'models/SHA256SUMS'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'))) {
  const [sum, name] = line.split(/\s+/);
  if (createHash('sha256').update(readFileSync(join(root, 'models', name))).digest('hex') !== sum) stop(`models/${name} does not match models/SHA256SUMS`);
}

// The tracking library tries to upload usage metrics; this part of the policy is what stops it.
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json')));
if (!/(^|;)\s*connect-src 'self'\s*(;|$)/.test(manifest.content_security_policy.extension_pages)) stop("manifest policy must keep connect-src 'self'");
const vendor = 'node_modules/@mediapipe/tasks-vision';

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// The tracker loads only the plain wasm pair (no second argument to forVisionTasks); the
// "module" pair next to it is 15 MB it never asks for.
const wasm = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'].map((name) => `${vendor}/wasm/${name}`);
// The licences go along: people who install from the store never see the repository.
for (const path of ['extension', 'src', 'packs', 'models', 'LICENSE', 'THIRD_PARTY_NOTICES.md', `${vendor}/vision_bundle.mjs`, ...wasm, `${vendor}/LICENSE`, `${vendor}/NOTICE`]) {
  // .gitkeep only holds an empty folder in git; it is not part of the extension.
  cpSync(join(root, path), join(out, path), { recursive: true, filter: (from) => !from.endsWith('.gitkeep') });
}

if (extraMatch) {
  // Tests read the hook's state; the shipped hook keeps it private.
  const marker = '// test build: window.__memecam = state;';
  const hookPath = join(out, 'extension/hook.js');
  const lines = readFileSync(hookPath, 'utf8').split('\n');
  const found = lines.filter((line) => line.includes(marker)).length;
  if (found !== 1) stop(`extension/hook.js must contain "${marker}" exactly once for a test build, found ${found}`);
  writeFileSync(hookPath, lines.map((line) => line.replace(marker, 'window.__memecam = state;')).join('\n'));

  for (const entry of [...manifest.content_scripts, ...manifest.web_accessible_resources]) entry.matches.push(extraMatch);
  // Let the test page embed the engine frame too, on any port. Only that rule is widened.
  const site = new URL(extraMatch.replace('*', ''));
  const policy = manifest.content_security_policy.extension_pages;
  const widened = policy.replace(/(^|;\s*)(frame-ancestors [^;]+)/, `$1$2 ${site.protocol}//${site.hostname}:*`);
  if (widened === policy) stop('manifest policy has no frame-ancestors rule for a test build to widen');
  manifest.content_security_policy.extension_pages = widened;
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`built ${out}`);

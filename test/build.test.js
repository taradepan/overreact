import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const script = join(root, 'scripts/build-extension.mjs');
let out;

before(() => {
  out = mkdtempSync(join(tmpdir(), 'memecam-build-'));
  execFileSync(process.execPath, [script, `--out=${out}`], { stdio: 'pipe' });
});
after(() => rmSync(out, { recursive: true, force: true }));

const built = (path) => join(out, path);
const readJson = (path) => JSON.parse(readFileSync(built(path), 'utf8'));
const walk = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(out, join(entry.parentPath, entry.name)));

test('every file the built manifest names is in the build', () => {
  const manifest = readJson('manifest.json');
  const named = [
    ...manifest.content_scripts.flatMap((entry) => entry.js),
    manifest.action.default_popup,
    ...Object.values(manifest.action.default_icon),
    ...Object.values(manifest.icons),
    ...manifest.web_accessible_resources.flatMap((entry) => entry.resources),
  ];
  assert.ok(named.length > 0);
  for (const path of named) assert.ok(existsSync(built(path)), `manifest names ${path}, which is not in the build`);
});

// Follows static imports, so a file that nothing loads shows up as extra weight in the build.
test('the shipped src files are exactly the ones the extension imports', () => {
  const reached = new Set();
  const visit = (file) => {
    if (reached.has(file)) return;
    reached.add(file);
    const code = readFileSync(built(file), 'utf8');
    for (const [, specifier] of code.matchAll(/^\s*import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm)) {
      if (!specifier.startsWith('.')) continue;
      visit(relative(out, resolve(dirname(built(file)), specifier)));
    }
  };
  visit('extension/engine.js');
  visit('extension/popup.js');

  for (const file of reached) assert.ok(existsSync(built(file)), `${file} is imported but not in the build`);
  const shipped = walk(built('src')).filter((file) => file.endsWith('.js'));
  for (const file of shipped) assert.ok(reached.has(file), `${file} ships but nothing imports it`);
  assert.deepEqual(shipped.sort(), [...reached].filter((file) => file.startsWith('src/')).sort());
  assert.ok(existsSync(built('node_modules/@mediapipe/tasks-vision/vision_bundle.mjs')));
});

test('nothing that is only for development or the demo ships', () => {
  const bad = walk(out).filter((file) => {
    const name = file.split('/').at(-1);
    return name === '.gitkeep' || name.includes('_module_internal') || name.endsWith('.map') || (name.endsWith('.md') && file !== 'THIRD_PARTY_NOTICES.md')
      || ['trace.js', 'main.js', 'recorder.js', 'package.json'].includes(name)
      || /^(test|demo|scripts|docs)\//.test(file);
  });
  assert.deepEqual(bad, []);
});

// People who get the package from the store never see the repository: the licences travel with it.
test('the licence and the third-party notices ship', () => {
  for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'extension/fonts/OFL.txt', 'node_modules/@mediapipe/tasks-vision/LICENSE']) {
    assert.ok(existsSync(built(file)), `${file} is not in the build`);
  }
});

test('the shipped page hook does not expose its state on window', () => {
  const lines = readFileSync(built('extension/hook.js'), 'utf8').split('\n');
  const exposed = lines.filter((line) => /window\.__memecam\s*=/.test(line.replace(/\/\/.*$/, '')));
  assert.deepEqual(exposed, []);
});

test('every listed pack has a file whose id matches and an effect that exists', () => {
  const ids = readJson('packs/index.json');
  assert.ok(ids.length > 0);
  for (const id of ids) {
    assert.ok(existsSync(built(`packs/${id}.json`)), `packs/${id}.json is listed but missing`);
    const pack = readJson(`packs/${id}.json`);
    assert.equal(pack.id, id);
    assert.ok(existsSync(built(`src/effects/${pack.effect}.js`)), `${id}: no src/effects/${pack.effect}.js`);
  }
});

test('the extension is limited to Google Meet', () => {
  const manifest = readJson('manifest.json');
  for (const entry of [...manifest.content_scripts, ...manifest.web_accessible_resources]) {
    assert.deepEqual(entry.matches, ['https://meet.google.com/*']);
  }
});

// The build empties its output folder, so these runs must stop before that.
test('a build aimed at the project root, or a test build without --out, is refused and deletes nothing', () => {
  for (const args of [['--out=.'], ['--match=http://localhost/*']]) {
    const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });
    assert.notEqual(result.status, 0, args.join(' '));
    assert.ok(existsSync(join(root, 'package.json')), `${args.join(' ')} deleted package.json`);
  }
});

// A test build lets a local page embed the engine frame. It must widen that one rule and no other.
test('a test build widens frame-ancestors and leaves the rest of the policy as it was', () => {
  const dir = mkdtempSync(join(tmpdir(), 'memecam-build-'));
  try {
    execFileSync(process.execPath, [script, `--out=${dir}`, '--match=http://127.0.0.1/*'], { stdio: 'pipe' });
    const rules = (policy) => Object.fromEntries(policy.split(';').map((rule) => rule.trim()).filter(Boolean).map((rule) => [rule.split(' ')[0], rule]));
    const shipped = rules(readJson('manifest.json').content_security_policy.extension_pages);
    const testing = rules(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).content_security_policy.extension_pages);
    assert.equal(testing['frame-ancestors'], `${shipped['frame-ancestors']} http://127.0.0.1:*`);
    assert.deepEqual({ ...testing, 'frame-ancestors': shipped['frame-ancestors'] }, shipped);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

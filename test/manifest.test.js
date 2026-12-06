import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root)));

// Width and height of a PNG, read from its header.
function pngSize(path) {
  const bytes = readFileSync(new URL(path, root));
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${path} is not a PNG`);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

// Chrome stretches a wrong-sized icon and the store rejects a missing one, so each listed file must
// exist at exactly the size it is listed under.
for (const [where, icons] of [['icons', manifest.icons], ['action.default_icon', manifest.action.default_icon]]) {
  test(`${where} lists the 16, 48 and 128 pixel icons, each a real PNG of that size`, () => {
    assert.deepEqual(Object.keys(icons ?? {}), ['16', '48', '128']);
    for (const [size, path] of Object.entries(icons)) {
      assert.match(path, /^extension\//, `${path} must sit in the folder the build copies`);
      assert.deepEqual(pngSize(path), [Number(size), Number(size)], path);
    }
  });
}

test('the package version matches the extension version', () => {
  assert.equal(JSON.parse(readFileSync(new URL('package.json', root))).version, manifest.version);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { inlineScriptHashes, policyFor, withPolicy } from "../scripts/csp.mjs";

const sha = (text: string) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
const count = (html: string) => html.split('http-equiv="Content-Security-Policy"').length - 1;

test("an inline script gets the hash of its exact text", () => {
  const text = 'self.__next_f=self.__next_f||[];push("</b>")';
  assert.deepEqual(inlineScriptHashes(`<script>${text}</script>`), [sha(text)]);
  assert.deepEqual(inlineScriptHashes(`<script type="module">${text}</script>`), [sha(text)]);
});

test("scripts with src, data blocks and empty scripts get no hash", () => {
  assert.deepEqual(inlineScriptHashes('<script src="/a.js" async></script>'), []);
  assert.deepEqual(inlineScriptHashes('<script type="application/ld+json">{"a":1}</script>'), []);
  assert.deepEqual(inlineScriptHashes("<script></script>"), []);
});

test("hashes are unique and in order of first appearance", () => {
  assert.deepEqual(inlineScriptHashes("<script>b</script><script>a</script><script>b</script>"), [sha("b"), sha("a")]);
});

test("the policy lists the hashes", () => {
  assert.match(policyFor(["'sha256-x'"]), /script-src 'self' https:\/\/static\.cloudflareinsights\.com 'sha256-x'; style-src/);
});

test("the policy lets in Cloudflare's visit counter and no other outside address", () => {
  const policy = policyFor([]);
  assert.match(policy, /script-src 'self' https:\/\/static\.cloudflareinsights\.com;/);
  assert.match(policy, /connect-src 'self' https:\/\/cloudflareinsights\.com;/);
  assert.deepEqual(policy.match(/https?:\/\/[^\s;]+/g), ["https://static.cloudflareinsights.com", "https://cloudflareinsights.com"]);
});

test("withPolicy puts one policy meta first in head", () => {
  const out = withPolicy('<html><head lang="en"><title>t</title><script>x()</script></head></html>');
  assert.equal(count(out), 1);
  assert.match(out, /<head lang="en"><meta http-equiv="Content-Security-Policy"/);
  assert.ok(out.includes(sha("x()")));
});

test("withPolicy keeps the charset tag in front of the policy", () => {
  const out = withPolicy('<html><head><meta charSet="utf-8"/><title>t</title></head></html>');
  assert.match(out, /<head><meta charSet="utf-8"\/><meta http-equiv="Content-Security-Policy"/);
});

test("withPolicy twice still gives one policy", () => {
  const once = withPolicy("<html><head><script>x()</script></head></html>");
  assert.equal(count(withPolicy(once)), 1);
  assert.equal(withPolicy(once), once);
});

test("missing head throws", () => {
  assert.throws(() => withPolicy("<html><body></body></html>"), /<head/);
});

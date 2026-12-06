import { test } from "node:test";
import assert from "node:assert/strict";
import { siteConfig } from "../site.config.ts";
import { install } from "../content/copy.ts";
import { installState, storeHref } from "../lib/install.ts";

const STORE = "https://chromewebstore.google.com/detail/overreact/abc";
const ZIP = "https://example.com/overreact.zip";
const desktop = { mobile: false, chromium: true };
const withStore = { ...siteConfig, storeUrl: STORE, buildZipUrl: null };
const withZip = { ...siteConfig, storeUrl: null, buildZipUrl: ZIP };
const withNothing = { ...siteConfig, storeUrl: null, buildZipUrl: null };

test("mobile: send button, note, and store link when the store URL is set", () => {
  const s = installState(withStore, { mobile: true, chromium: true });
  assert.equal(s.primary.kind, "send");
  assert.equal(s.primary.label, install.send);
  assert.equal(s.primary.href, null);
  assert.equal(s.note, install.sendNote);
  assert.deepEqual(s.secondary, { label: install.storeLink, href: storeHref(withStore) });
});

test("mobile without a store URL: no secondary link, even with a zip", () => {
  const s = installState({ ...withZip }, { mobile: true, chromium: false });
  assert.equal(s.primary.kind, "send");
  assert.equal(s.secondary, null);
});

test("store URL, desktop Chromium: store button, no note", () => {
  const s = installState(withStore, desktop);
  assert.equal(s.primary.kind, "store");
  assert.equal(s.primary.label, install.store);
  assert.equal(s.primary.href, storeHref(withStore));
  assert.equal(s.note, null);
  assert.equal(s.secondary, null);
});

test("store URL, desktop not Chromium: same button with the Chrome note", () => {
  const s = installState(withStore, { mobile: false, chromium: false });
  assert.equal(s.primary.kind, "store");
  assert.equal(s.primary.href, storeHref(withStore));
  assert.equal(s.note, install.notChrome);
});

test("no store URL, zip set: zip button and note", () => {
  const s = installState(withZip, desktop);
  assert.equal(s.primary.kind, "zip");
  assert.equal(s.primary.label, install.zip);
  assert.equal(s.primary.href, ZIP);
  assert.equal(s.note, install.zipNote);
});

test("nothing set: disabled button without a link", () => {
  const s = installState(withNothing, desktop);
  assert.equal(s.primary.kind, "none");
  assert.equal(s.primary.label, install.none);
  assert.equal(s.primary.href, null);
  assert.equal(s.note, null);
});

test("nothing set, on a phone: the same disabled button, no offer to send a link", () => {
  const s = installState(withNothing, { mobile: true, chromium: true });
  assert.equal(s.primary.kind, "none");
  assert.equal(s.primary.label, install.none);
  assert.equal(s.note, null);
  assert.equal(s.secondary, null);
});

test("store href carries the three utm values from the config", () => {
  const url = new URL(storeHref(withStore) ?? "");
  assert.equal(url.origin + url.pathname, STORE);
  assert.equal(url.searchParams.get("utm_source"), siteConfig.utm.source);
  assert.equal(url.searchParams.get("utm_medium"), siteConfig.utm.medium);
  assert.equal(url.searchParams.get("utm_campaign"), siteConfig.utm.campaign);
  assert.equal(storeHref(withNothing), null);
});

test("no href is ever empty or '#'", () => {
  for (const storeUrl of [STORE, null])
    for (const buildZipUrl of [ZIP, null])
      for (const mobile of [true, false])
        for (const chromium of [true, false]) {
          const s = installState({ ...siteConfig, storeUrl, buildZipUrl }, { mobile, chromium });
          for (const href of [s.primary.href, s.secondary?.href]) {
            assert.notEqual(href, "");
            assert.notEqual(href, "#");
          }
        }
});

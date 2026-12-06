import { test } from "node:test";
import assert from "node:assert/strict";
import { llmsText } from "../lib/llms.ts";

const product = { version: "1.2.3", minChrome: "116", storeTitle: "", description: "", permissions: ["storage"], sites: ["meet.google.com"] };
const text = llmsText(product, { total: 32, on: 22, off: 10, experimental: 5 });
const lines = text.split("\n");

test("starts with one title and a summary", () => {
  assert.equal(lines[0], "# Overreact");
  assert.equal(lines.filter((line) => line.startsWith("# ")).length, 1);
  assert.match(lines[2], /^> Overreact is a free, open-source Chrome extension/);
});

test("carries the facts from the manifest", () => {
  assert.ok(lines.includes("- Version 1.2.3. Made for Chrome 116 or newer on a computer."));
  assert.ok(lines.includes("- Permissions: storage. Sites it runs on: meet.google.com."));
});

test("lists both pages with full addresses, in the only ## section", () => {
  assert.deepEqual(lines.filter((line) => line.startsWith("## ")), ["## Pages"]);
  const links = lines.slice(lines.indexOf("## Pages")).filter((line) => line.startsWith("- ["));
  assert.equal(links.length, 2);
  assert.match(links[0], /^- \[Overreact\]\(https:\/\/overreact\.meme\/\): /);
  assert.match(links[1], /^- \[Privacy policy\]\(https:\/\/overreact\.meme\/privacy\): /);
});

test("has no no-break spaces", () => {
  assert.ok(!text.includes("\u00a0"));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePolicy, readPolicy } from "../lib/policy.ts";

test("parses the real privacy policy", () => {
  const nodes = readPolicy();
  assert.equal(nodes[0].type, "h1");
  assert.ok(nodes.some((n) => n.type === "ul"));
  assert.ok(nodes.filter((n) => n.type === "h2").length >= 5);
});

test("joins wrapped lines into one paragraph", () => {
  assert.deepEqual(parsePolicy("# Title\n\nOne\ntwo.\n\nThree."), [
    { type: "h1", text: "Title" },
    { type: "p", text: "One two." },
    { type: "p", text: "Three." },
  ]);
});

test("reads a list", () => {
  assert.deepEqual(parsePolicy("- a;\n- b\n  wrapped."), [{ type: "ul", items: ["a;", "b wrapped."] }]);
});

test("stops on Markdown it does not know, naming the line", () => {
  assert.throws(() => parsePolicy("# T\n\n| a | b |"), /PRIVACY\.md line 3: unsupported syntax/);
  assert.throws(() => parsePolicy("Some **bold** text"), /PRIVACY\.md line 1: unsupported syntax/);
  assert.throws(() => parsePolicy("### Deep"), /PRIVACY\.md line 1: unsupported syntax/);
  assert.throws(() => parsePolicy("See [here](https://example.com)"), /PRIVACY\.md line 1: unsupported syntax/);
});

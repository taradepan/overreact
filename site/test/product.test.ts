import { test } from "node:test";
import assert from "node:assert/strict";
import { readProduct } from "../lib/product.ts";

test("reads the product facts from the extension manifest", () => {
  const product = readProduct();
  assert.match(product.version, /^\d+\.\d+\.\d+$/);
  assert.equal(product.minChrome, "116");
  assert.equal(product.storeTitle, "Overreact: Gesture Meme Effects for Google Meet™");
  assert.ok(product.description.length > 20);
  assert.deepEqual(product.permissions, ["storage"]);
  assert.deepEqual(product.sites, ["meet.google.com"]);
});

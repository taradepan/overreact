import { test } from "node:test";
import assert from "node:assert/strict";
import { readGestures } from "../lib/packs.ts";

const gestures = readGestures();
const byId = (id: string) => gestures.find((g) => g.id === id)!;

test("reads every pack in the order of packs/index.json", () => {
  assert.equal(gestures.length, 32);
  assert.equal(gestures[0].id, "infinite-void");
});

test("knows which gestures start switched on", () => {
  assert.equal(gestures.filter((g) => g.defaultOn).length, 22);
  assert.equal(byId("stonks").defaultOn, true);
  assert.equal(byId("jaw-drop").defaultOn, false);
});

test("lifts the Experimental mark out of the instruction", () => {
  assert.equal(gestures.filter((g) => g.experimental).length, 5);
  assert.equal(byId("shrug").experimental, true);
  assert.equal(byId("shrug").hint, "Shrug with both palms up, hands out to your sides, and hold");
  for (const g of gestures) assert.doesNotMatch(g.hint, /^Experimental/);
});

test("every gesture has a name, an instruction and a length", () => {
  for (const g of gestures) {
    assert.ok(g.name.length > 0, g.id);
    assert.ok(g.hint.length > 0, g.id);
    assert.ok(g.durationMs >= 4000 && g.durationMs <= 7000, g.id);
  }
});

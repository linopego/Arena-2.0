import assert from "node:assert/strict";
import { test } from "node:test";
import { COMMON, NO_ADJUST, adjustFor, mediaRect, parseAdjusts, setAdjust } from "../src/core/adjust.ts";

const wall = { width: 800, height: 200 };
const file = { width: 100, height: 100 };

test("senza regolazione valgono i tre adattamenti", () => {
  assert.deepEqual(mediaRect(wall, file, "fill", NO_ADJUST), { x: 0, y: 0, width: 800, height: 200 });
  assert.deepEqual(mediaRect(wall, file, "contain", NO_ADJUST), { x: 300, y: 0, width: 200, height: 200 });
  assert.deepEqual(mediaRect(wall, file, "cover", NO_ADJUST), { x: 0, y: -300, width: 800, height: 800 });
});

test("larghezza, altezza e spostamento sono indipendenti e partono dal centro", () => {
  assert.deepEqual(mediaRect(wall, file, "fill", { width: 50, height: 200, x: 25, y: 0 }), { x: 400, y: -100, width: 400, height: 400 });
});

test("ogni ledwall può avere la sua, e quella comune le sostituisce tutte", () => {
  const wide = { ...NO_ADJUST, width: 150 };
  const tall = { ...NO_ADJUST, height: 150 };
  let all = setAdjust({}, "a", COMMON, wide);
  all = setAdjust(all, "a", "FASCIA", tall);
  assert.deepEqual([adjustFor(all, "a", "DX"), adjustFor(all, "a", "FASCIA"), adjustFor(all, "b", "DX")], [wide, tall, NO_ADJUST]);
  assert.deepEqual(adjustFor(setAdjust(all, "a", COMMON, wide), "a", "FASCIA"), wide);
});

test("valori salvati non validi vengono corretti", () => {
  assert.deepEqual(parseAdjusts({ a: { "": { width: 9999, height: "x", x: -500 } }, b: 3 }), {
    a: { "": { width: 400, height: 100, x: -100, y: 0 } },
    b: {},
  });
});

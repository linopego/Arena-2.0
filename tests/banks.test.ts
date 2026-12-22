import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_BANKS, freeSlot, move, parseBanks, slotCount } from "../src/core/banks.ts";

const items = [
  { id: "a", bank: 0, slot: 0 },
  { id: "b", bank: 0, slot: 1 },
  { id: "c", bank: 1, slot: 0 },
];

test("trova il primo posto libero del bank", () => {
  assert.equal(freeSlot(items, 0), 2);
  assert.equal(freeSlot(items, 0, 5), 5);
  assert.equal(freeSlot(items, 2), 0);
});

test("spostare su un posto occupato scambia i due", () => {
  assert.deepEqual(move(items, "a", { bank: 1, slot: 0 }), [
    { id: "a", bank: 1, slot: 0 },
    { id: "c", bank: 0, slot: 0 },
  ]);
  assert.deepEqual(move(items, "a", { bank: 0, slot: 9 }), [{ id: "a", bank: 0, slot: 9 }]);
  assert.deepEqual(move(items, "a", { bank: 0, slot: 0 }), []);
});

test("c'è sempre almeno un posto libero", () => {
  assert.equal(slotCount([], 0), 30);
  assert.equal(slotCount([{ bank: 0, slot: 29 }], 0), 40);
});

test("bank salvati male tornano a quelli iniziali", () => {
  assert.deepEqual(parseBanks("x"), DEFAULT_BANKS);
  assert.equal(parseBanks({ names: ["Mamma Mia"], current: 4 }).current, 0);
});

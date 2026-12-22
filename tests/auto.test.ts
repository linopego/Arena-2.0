import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_AUTO, nextChange, nextItem, parseAuto } from "../src/core/auto.ts";

const item = (id: string, slot: number, over = false, bank = 0) => ({ id, slot, over, bank });
const items = [item("c", 7), item("a", 0), item("logo", 1, true), item("b", 3), item("x", 0, false, 1)];

test("scorre il bank in ordine, senza loghi e senza altri bank", () => {
  const after = (id: string) => nextItem(items, 0, (i) => i === id)?.id;
  assert.deepEqual([after("a"), after("b"), after("c"), after("nessuno")], ["b", "c", "a", "a"]);
});

test("con una sola grafica già in onda non cambia nulla", () => {
  assert.equal(nextItem(items, 1, (i) => i === "x"), null);
  assert.equal(nextItem(items, 5, () => false), null);
});

test("il cambio cade sul battito o dopo i secondi scelti", () => {
  const tempo = { bpm: 120, beatAt: 0 };
  assert.equal(nextChange({ ...DEFAULT_AUTO, every: "beats:8" }, tempo, 10), 4000);
  assert.equal(nextChange({ ...DEFAULT_AUTO, every: "seconds:30" }, tempo, 10), 30_010);
  assert.deepEqual(parseAuto({ every: "x", bank: -1 }), DEFAULT_AUTO);
});

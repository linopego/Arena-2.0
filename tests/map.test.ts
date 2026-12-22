import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { overlaps, parseMap, usedArea } from "../src/core/map.ts";

const screen = (over = {}) => ({ name: "A", x: 0, y: 0, width: 100, height: 50, ...over });
const map = (screens: unknown, over = {}) => ({ name: "Test", width: 300, height: 100, screens, ...over });
const errorsOf = (input: unknown) => {
  const result = parseMap(input);
  return result.ok ? [] : result.errors;
};

test("la mappa in config/mappa.json è valida", () => {
  const file = new URL("../config/mappa.json", import.meta.url);
  assert.deepEqual(errorsOf(JSON.parse(readFileSync(file, "utf8"))), []);
});

test("accetta schermi affiancati che toccano i bordi del canvas", () => {
  const result = parseMap(map([screen(), screen({ name: "B", x: 100, width: 200, height: 100 })]));
  assert.ok(result.ok);
  assert.equal(result.map.screens.length, 2);
});

test("rifiuta uno schermo che esce dal canvas", () => {
  assert.match(errorsOf(map([screen({ x: 201 })]))[0], /esce dal canvas/);
  assert.match(errorsOf(map([screen({ y: 51 })]))[0], /esce dal canvas/);
});

test("la FASCIA sotto gli schermi non entra nel vecchio canvas alto 400", () => {
  const fascia = { name: "FASCIA", x: 326, y: 328, width: 2048, height: 256 };
  assert.match(errorsOf({ width: 2700, height: 400, screens: [fascia] })[0], /esce dal canvas/);
});

test("rifiuta schermi sovrapposti anche di un solo pixel", () => {
  assert.match(errorsOf(map([screen(), screen({ name: "B", x: 99 })]))[0], /si sovrappone a A/);
  assert.equal(overlaps(screen(), screen({ x: 100 })), false);
});

test("rifiuta nomi mancanti o ripetuti", () => {
  assert.match(errorsOf(map([screen({ name: " " })]))[0], /manca il nome/);
  assert.match(errorsOf(map([screen(), screen({ x: 100 })]))[0], /nome ripetuto/);
});

test("rifiuta misure non intere, negative o mancanti", () => {
  for (const bad of [{ x: 1.5 }, { y: -1 }, { width: 0 }, { height: "50" }, { x: undefined }]) {
    assert.match(errorsOf(map([screen(bad)]))[0], /pixel interi/);
  }
  assert.match(errorsOf(map([screen()], { width: 0 }))[0], /canvas/);
});

test("l'area usata contiene tutti gli schermi e niente di più", () => {
  const screens = [screen({ x: 10, y: 20 }), screen({ name: "B", x: 150, y: 30 })];
  assert.deepEqual(usedArea({ name: "", width: 300, height: 100, screens }), { x: 10, y: 20, width: 240, height: 60 });
});

test("rifiuta una mappa vuota o non valida", () => {
  assert.equal(errorsOf(null).length, 1);
  assert.match(errorsOf(map([]))[0], /almeno uno schermo/);
});

test("elenca tutti gli errori insieme", () => {
  assert.equal(errorsOf(map([screen({ x: 250 }), screen({ name: "" , x: -1 })])).length, 3);
});

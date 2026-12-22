import assert from "node:assert/strict";
import { test } from "node:test";
import { EACH, EMPTY_SHOW, WHOLE, isOnAir, launch, parseShow, stopAll, stopClip } from "../src/core/show.ts";

const screen = (name: string, x: number) => ({ name, x, y: 0, width: 100, height: 100 });
const map = { name: "Test", width: 200, height: 100, screens: [screen("SX", 0), screen("DX", 100)] };
const play = (clipId: string) => ({ key: `k-${clipId}`, clipId, startedAt: 1 });

test("un contenuto su tutta l'uscita sostituisce anche i singoli schermi", () => {
  const before = launch(EMPTY_SHOW, map, play("a"), "SX");
  const after = launch(before, map, play("b"), WHOLE);
  assert.equal(after.base?.clipId, "b");
  assert.deepEqual(after.screens, {});
  assert.equal(isOnAir(after, "a"), false);
});

test("un contenuto su uno schermo lascia in onda il resto", () => {
  let show = launch(EMPTY_SHOW, map, play("sfondo"), WHOLE);
  show = launch(show, map, play("a"), "SX");
  show = launch(show, map, play("b"), "DX");
  assert.deepEqual([show.base?.clipId, show.screens.SX.clipId, show.screens.DX.clipId], ["sfondo", "a", "b"]);
});

test("'ogni schermo' riempie tutti gli schermi con lo stesso avvio", () => {
  const show = launch(launch(EMPTY_SHOW, map, play("sfondo"), WHOLE), map, play("logo"), EACH);
  assert.equal(show.base, null);
  assert.deepEqual(show.screens, { SX: play("logo"), DX: play("logo") });
});

test("se lo schermo scelto non c'è più, il contenuto va su ogni schermo", () => {
  assert.deepEqual(Object.keys(launch(EMPTY_SHOW, map, play("a"), "VECCHIO").screens), ["SX", "DX"]);
});

test("fermare un contenuto non tocca gli altri", () => {
  const show = stopClip(launch(launch(EMPTY_SHOW, map, play("a"), "SX"), map, play("b"), "DX"), "a");
  assert.deepEqual(Object.keys(show.screens), ["DX"]);
});

test("togliere tutto conserva luminosità, blackout e dissolvenza", () => {
  const settings = { dimmer: 0.4, blackout: true, fadeMs: 2000 };
  assert.deepEqual(stopAll({ ...launch(EMPTY_SHOW, map, play("a"), WHOLE), ...settings }), { ...EMPTY_SHOW, ...settings });
});

test("lo stato salvato si rilegge uguale e i valori rovinati vengono scartati", () => {
  const show = launch(EMPTY_SHOW, map, play("a"), "SX");
  assert.deepEqual(parseShow(JSON.parse(JSON.stringify(show))), show);
  assert.deepEqual(parseShow(null), EMPTY_SHOW);
  assert.deepEqual(parseShow({ base: 3, screens: { SX: {} }, dimmer: "x" }), EMPTY_SHOW);
  assert.equal(parseShow({ dimmer: 7 }).dimmer, 1);
});

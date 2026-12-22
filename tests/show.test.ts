import assert from "node:assert/strict";
import { test } from "node:test";
import { CANVAS, EACH, EMPTY_SHOW, WHOLE, commit, isOnAir, joinScreens, placed, launch, parseShow, stopAll, stopClip, suggestTarget, targetScreens } from "../src/core/show.ts";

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
  const expected = { ...play("logo"), target: EACH };
  assert.deepEqual(show.screens, { SX: expected, DX: expected });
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

test("propone la destinazione dalle dimensioni e dal nome del file", () => {
  const wall = {
    name: "",
    width: 2048,
    height: 900,
    screens: [
      { name: "CENTRALE", x: 0, y: 0, width: 896, height: 256 },
      { name: "DX", x: 1152, y: 0, width: 896, height: 256 },
      { name: "FASCIA", x: 0, y: 256, width: 2048, height: 256 },
    ],
  };
  const video = (name: string, width: number, height: number) => suggestTarget(wall, { name, kind: "video", width, height });
  assert.equal(video("natale.mp4", 2048, 512), WHOLE);
  assert.equal(video("natale.mp4", 4096, 1024), WHOLE); // stesse proporzioni, più definita
  assert.equal(video("natale.mp4", 1920, 1080), WHOLE);
  assert.equal(video("natale.mp4", 2048, 900), CANVAS);
  assert.equal(video("natale.mp4", 2048, 256), "FASCIA");
  assert.equal(video("natale_DX_896x256.mp4", 896, 256), "DX");
  assert.equal(video("natale.mp4", 896, 256), "CENTRALE|DX"); // i due ledwall con quella forma
  assert.equal(video("natale_DX_FASCIA.mp4", 1920, 1080), "DX|FASCIA");
  assert.equal(video("CENTRALE_DX_FASCIA.mp4", 2048, 512), WHOLE);
  assert.equal(suggestTarget(wall, { name: "natale.html", kind: "html", width: 0, height: 0 }), WHOLE);
  assert.equal(suggestTarget(wall, { name: "natale fascia.html", kind: "html", width: 0, height: 0 }), "FASCIA");
  assert.equal(suggestTarget(wall, { name: "logo.png", kind: "image", width: 500, height: 500 }), EACH);
});

test("la destinazione decide se il file copre il monitor o solo i ledwall", () => {
  const onMonitor = launch(EMPTY_SHOW, map, play("a"), CANVAS);
  assert.equal(onMonitor.base?.canvas, true);
  assert.equal(launch(EMPTY_SHOW, map, onMonitor.base!, WHOLE).base?.canvas, false);
});

test("il logo sopra non tocca il loop, e il loop non tocca il logo", () => {
  let show = launch(EMPTY_SHOW, map, play("loop"), WHOLE);
  show = launch(show, map, play("logo"), EACH, true);
  assert.equal(show.base?.clipId, "loop");
  assert.equal(show.over.screens.DX.clipId, "logo");
  show = launch(show, map, play("altro"), WHOLE);
  assert.ok(isOnAir(show, "logo") && isOnAir(show, "altro") && !isOnAir(show, "loop"));
  assert.equal(isOnAir(stopClip(show, "logo"), "logo"), false);
  assert.equal(isOnAir(stopAll(show), "logo"), false);
});

test("la prova va in onda senza far ripartire ciò che c'era già", () => {
  const live = { ...launch(EMPTY_SHOW, map, play("a"), "SX"), dimmer: 0.5 };
  const cue = launch({ ...live, dimmer: 1 }, map, play("b"), "DX");
  const result = commit(live, cue, 5000);
  assert.equal(result.screens.SX.startedAt, 1);
  assert.equal(result.screens.DX.startedAt, 5000);
  assert.equal(result.dimmer, 0.5); // la luminosità resta quella in sala
  assert.equal(result.at, 5000);
});

test("uno show salvato prima dei due livelli si rilegge", () => {
  const { over, at, quantize, volume, ...old } = launch(EMPTY_SHOW, map, play("a"), WHOLE);
  assert.deepEqual(parseShow(old), { ...old, over: EMPTY_SHOW.over, at: 0, quantize: 0, volume: 1 });
});

test("una grafica può andare solo su alcuni schermi, gli altri restano come sono", () => {
  const three = { ...map, screens: [...map.screens, { name: "FASCIA", x: 0, y: 500, width: 10, height: 10 }] };
  const [a, b] = three.screens.map((s) => s.name);
  const before = launch(EMPTY_SHOW, three, play("sfondo"), WHOLE);
  const show = launch(before, three, play("loop"), joinScreens(three, [a, b]));
  assert.deepEqual(Object.keys(show.screens), [a, b]);
  assert.equal(show.base?.clipId, "sfondo");
  assert.equal(joinScreens(three, three.screens.map((s) => s.name)), EACH);
  assert.deepEqual(targetScreens(three, `${a}|sparito`), [a]);
  assert.equal(targetScreens(three, "sparito").length, 3);
  assert.deepEqual(targetScreens(three, WHOLE), []);
});

test("la posizione comune vale per i loop e non per i loghi", () => {
  const common = { target: "SX", own: false };
  assert.equal(placed(common, { target: WHOLE, over: false }), "SX");
  assert.equal(placed(common, { target: EACH, over: true }), EACH);
  assert.equal(placed({ target: "", own: true }, { target: WHOLE, over: false }), WHOLE);
});

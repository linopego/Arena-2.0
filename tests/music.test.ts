import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateTempo, onsets } from "../src/core/beat-detector.ts";
import { autoBeats, beatLevels, createFollower, followsMusic, parseMusic, pulse, SILENCE } from "../src/core/music.ts";
import { VISUALS, visualPage } from "../src/core/visuals.ts";

const DT = 0.01;
/** Colpi ogni mezzo secondo sopra un basso continuo. */
const kick = (t: number, gain = 1) => ({ bass: gain * (0.1 + 0.3 * Math.exp(-(t % 0.5) * 12)), mid: gain * 0.1, high: gain * 0.05 });

test("levels follow the kicks whatever the volume", () => {
  for (const gain of [1, 0.05]) {
    const follow = createFollower();
    const last: number[] = [];
    for (let t = 0; t < 6; t += DT) {
      const { bass } = follow(kick(t, gain), DT);
      if (t > 5) last.push(bass);
    }
    assert.ok(Math.max(...last) > 0.9, `peak ${Math.max(...last)}`);
    assert.ok(Math.min(...last) < 0.25, `rest ${Math.min(...last)}`);
  }
});

test("silence and background noise give no movement", () => {
  const follow = createFollower();
  let levels = SILENCE;
  for (let t = 0; t < 5; t += DT) levels = follow({ bass: 0.0005 * Math.random(), mid: 0.0005, high: 0.0003 }, DT);
  assert.deepEqual(levels, SILENCE);
  assert.deepEqual(pulse(levels, 1), { scale: 1, opacity: 1 });
});

test("loops last whole bars, close to their own speed", () => {
  assert.equal(autoBeats(20, 124), 40);
  assert.equal(autoBeats(8, 120), 16);
  assert.equal(autoBeats(0.5, 120), 1);
  for (let bpm = 70; bpm <= 180; bpm++) for (const d of [4, 7, 10, 20]) {
    const speed = (d * bpm) / 60 / autoBeats(d, bpm);
    assert.ok(speed > 0.7 && speed < 1.5, `${d}s ${bpm}: ${speed}`);
  }
});

test("a small tempo correction keeps the same length", () => {
  const [low, high] = [autoBeats(10, 107), autoBeats(10, 109)];
  assert.notEqual(low, high);
  assert.equal(autoBeats(10, 109, low), low);
  assert.notEqual(autoBeats(10, 140, low), low);
});

test("only short silent loops follow unless chosen", () => {
  const loop = { kind: "video", over: false, duration: 20 };
  assert.equal(followsMusic(loop, false), true);
  assert.equal(followsMusic(loop, true), false);
  assert.equal(followsMusic({ ...loop, duration: 98 }, false), false);
  assert.equal(followsMusic({ ...loop, over: true }, false), false);
  assert.equal(followsMusic({ ...loop, duration: 98, follow: true }, true), true);
  assert.equal(followsMusic({ ...loop, follow: false }, false), false);
});

test("without listening the kick falls on the beat", () => {
  const tempo = { bpm: 120, beatAt: 0 };
  assert.equal(beatLevels(tempo, 1000).bass, 1);
  assert.ok(beatLevels(tempo, 1450).bass < 0.05);
});

test("saved settings are checked", () => {
  assert.deepEqual(parseMusic(null), { on: false, amount: 0.5 });
  assert.deepEqual(parseMusic({ on: true, amount: 7 }), { on: true, amount: 1 });
});

test("an offbeat bass does not hide the real tempo", () => {
  const hop = 512 / 48000;
  const beat = 60 / 124;
  const energy = Array.from({ length: Math.floor(8 / hop) }, (_, i) => {
    const t = i * hop;
    return Math.exp(-(t % beat) * 18) + 0.35 * Math.exp(-((t + beat / 2) % beat) * 10) + 0.001;
  });
  const found = estimateTempo(onsets(energy), hop);
  assert.ok(found && Math.abs(found.bpm - 124) < 1.5, `${found?.bpm}`);
});

test("every visual has a page", () => {
  for (const { id, name } of VISUALS) assert.match(visualPage(id)!, new RegExp(`<title>${name}</title>`));
  assert.equal(visualPage("altro"), null);
});

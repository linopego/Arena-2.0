import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateTempo, onsets } from "../src/core/beat-detector.ts";
import { DEFAULT_TEMPO, addTap, beatPhase, bpmFromTaps, keepBar, loopRate, nextBeat, tempoFromTaps, parseTempo } from "../src/core/tempo.ts";

test("il tap calcola i BPM dal terzo tocco", () => {
  let taps: number[] = [];
  for (const at of [0, 500]) taps = addTap(taps, at);
  assert.equal(bpmFromTaps(taps), null);
  for (const at of [1000, 1500]) taps = addTap(taps, at);
  assert.equal(bpmFromTaps(taps), 120);
});

test("il tap media le imprecisioni e riparte dopo una pausa", () => {
  const taps = [0, 480, 1010, 1490, 2000].reduce<number[]>(addTap, []);
  assert.equal(bpmFromTaps(taps), 120);
  assert.deepEqual(addTap(taps, 9000), [9000]);
});

test("un loop già in fase va alla velocità esatta", () => {
  // 8 battiti a 120 BPM durano 4 s: un video di 4 s resta a 1x, uno di 8 s va a 2x.
  assert.equal(loopRate({ bpm: 120, beatAt: 0 }, 8, 4, 0, 0), 1);
  assert.equal(loopRate({ bpm: 120, beatAt: 0 }, 8, 8, 0, 0), 2);
});

test("un loop fuori fase si riallinea al battito e ci resta", () => {
  const tempo = { bpm: 128, beatAt: 0 };
  const [beats, duration] = [16, 10];
  let position = 0.27;
  for (let now = 0; now < 20_000; now += 50) position = (position + loopRate(tempo, beats, duration, position, now) * 0.05) % duration;
  const phase = (position / (duration / beats)) % 1;
  const error = Math.abs(phase - beatPhase(tempo, 20_000));
  assert.ok(Math.min(error, 1 - error) < 0.03, `errore ${error}`);
});

test("un tempo salvato male torna a quello iniziale", () => {
  assert.deepEqual(parseTempo({ bpm: "x" }), DEFAULT_TEMPO);
  assert.equal(parseTempo({ bpm: 900, beatAt: 1 }).bpm, 220);
});

const HOP = 512 / 48_000;

/** Numeri casuali ma riproducibili. */
function randomFrom(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Energia dei bassi di una cassa in quattro, con rumore e un colpo in levare. */
function kick(bpm: number, seconds: number, noise: number, firstBeat = 0.1) {
  const random = randomFrom(7);
  const period = 60 / bpm;
  return Array.from({ length: Math.round(seconds / HOP) }, (_, i) => {
    const t = i * HOP - firstBeat;
    const since = ((t % period) + period) % period;
    const off = (since + period / 2) % period;
    return Math.exp(-since * 18) + 0.15 * Math.exp(-off * 30) + noise * random();
  });
}

for (const bpm of [90, 100, 124, 128, 140, 174]) {
  test(`riconosce una cassa a ${bpm} BPM e dove cade il battito`, () => {
    const energy = kick(bpm, 8, 0.1);
    const found = estimateTempo(onsets(energy), HOP);
    assert.ok(found);
    assert.ok(Math.abs(found.bpm - bpm) < 1.5, `trovati ${found.bpm}`);
    const expected = ((energy.length - 1) * HOP - 0.1) % (60 / bpm);
    const error = Math.abs(found.sinceBeat - expected);
    assert.ok(Math.min(error, 60 / bpm - error) < 0.05, `fase ${found.sinceBeat}, attesa ${expected}`);
    assert.ok(found.confidence > 0.3, `fiducia ${found.confidence}`);
  });
}

test("silenzio e rumore non danno un tempo affidabile", () => {
  assert.equal(estimateTempo(new Float32Array(800), HOP), null);
  for (const seed of [1, 7, 99, 1234, 98765]) {
    const energy = Array.from({ length: 750 }, randomFrom(seed));
    assert.ok((estimateTempo(onsets(energy), HOP)?.confidence ?? 0) < 0.25);
  }
});

test("il prossimo battito e la prossima battuta", () => {
  const tempo = { bpm: 120, beatAt: 1000 };
  assert.equal(nextBeat(tempo, 1, 1200), 1500);
  assert.equal(nextBeat(tempo, 1, 1500), 2000); // esattamente sul battito: il successivo
  assert.equal(nextBeat(tempo, 4, 1200), 3000);
});

test("la correzione dall'ascolto non sposta l'uno", () => {
  const old = { bpm: 120, beatAt: 0 };
  // Stesso ritmo, ma riferito a un battito qualsiasi e con 20 ms di differenza.
  const fixed = keepBar(old, { bpm: 120, beatAt: 9 * 500 + 20 }, 10_000);
  assert.equal(nextBeat(fixed, 4, 10_100), 12_020);
});

test("dopo molti tocchi il primo rimasto è ancora l'uno", () => {
  let taps: number[] = [];
  for (let i = 0; i < 30; i++) taps = addTap(taps, i * 500);
  assert.equal(taps[0] % 2000, 0);
  assert.equal(bpmFromTaps(taps), 120);
});

test("la battuta parte dal primo tocco", () => {
  const taps = [0, 500, 1000, 1500, 2000, 2500]; // l'ultimo è il secondo battito della seconda battuta
  assert.deepEqual(tempoFromTaps(taps, { bpm: 90, beatAt: 0 }, 10_000), { bpm: 120, beatAt: 9500 });
});

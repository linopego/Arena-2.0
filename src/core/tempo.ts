export type Tempo = {
  bpm: number;
  /** Istante (Date.now) di un battito qualsiasi: da qui si ricavano tutti gli altri. */
  beatAt: number;
};

export const MIN_BPM = 40;
export const MAX_BPM = 220;
export const DEFAULT_TEMPO: Tempo = { bpm: 120, beatAt: 0 };

const TAP_PAUSE = 2000; // oltre questa pausa si ricomincia a contare
const MAX_TAPS = 12;
const BAR = 4;

export const clampBpm = (bpm: number) =>
  Math.round(Math.min(MAX_BPM, Math.max(MIN_BPM, bpm)) * 10) / 10;

export function addTap(taps: number[], at: number): number[] {
  const last = taps.at(-1);
  if (last === undefined || at <= last || at - last > TAP_PAUSE) return [at];
  // Si scarta una battuta intera, così il primo tocco rimasto cade sempre sull'uno.
  return [...(taps.length >= MAX_TAPS ? taps.slice(BAR) : taps), at];
}

/** Servono almeno tre tocchi: due soli possono essere un errore. */
export function bpmFromTaps(taps: number[]): number | null {
  if (taps.length < 3) return null;
  return clampBpm((60_000 * (taps.length - 1)) / (taps[taps.length - 1] - taps[0]));
}

const fraction = (n: number) => n - Math.floor(n);

/** Tempo dopo un tocco avvenuto adesso: il primo della serie è l'uno della battuta. */
export function tempoFromTaps(taps: number[], old: Tempo, now: number): Tempo {
  const bpm = bpmFromTaps(taps) ?? old.bpm;
  return { bpm, beatAt: now - (((taps.length - 1) % BAR) * 60_000) / bpm };
}

/** Posizione nel battito corrente, da 0 (inizio) a 1. */
export const beatPhase = (tempo: Tempo, now: number) => fraction(((now - tempo.beatAt) * tempo.bpm) / 60_000);

/** Prossimo istante che cade su un multiplo di `beats` battiti. */
export function nextBeat(tempo: Tempo, beats: number, now: number): number {
  const step = (beats * 60_000) / tempo.bpm;
  return tempo.beatAt + (Math.floor((now - tempo.beatAt) / step + 1e-6) + 1) * step;
}

/** Corregge il tempo senza perdere il conto della battuta: l'uno resta dov'era. */
export function keepBar(old: Tempo, next: Tempo, now: number): Tempo {
  const position = (t: Tempo) => fraction(((now - t.beatAt) * t.bpm) / 60_000 / BAR) * BAR;
  const shift = Math.round(position(next) - position(old));
  return { ...next, beatAt: next.beatAt + (shift * 60_000) / next.bpm };
}

/**
 * Velocità con cui riprodurre un loop perché duri `beats` battiti. Se il loop è avanti
 * o indietro lo rallenta o accelera di poco, così si riallinea senza salti visibili.
 */
export function loopRate(tempo: Tempo, beats: number, duration: number, position: number, now: number): number {
  const beatLength = duration / beats;
  const base = (beatLength * tempo.bpm) / 60;
  let error = beatPhase(tempo, now) - fraction(position / beatLength);
  if (error > 0.5) error -= 1;
  if (error < -0.5) error += 1;
  const nudge = Math.min(0.15, Math.max(-0.15, error * 0.5));
  return Math.min(8, Math.max(0.1, base * (1 + nudge)));
}

export function parseTempo(input: unknown): Tempo {
  const t = (typeof input === "object" && input !== null ? input : {}) as Partial<Tempo>;
  if (!Number.isFinite(t.bpm) || !Number.isFinite(t.beatAt)) return DEFAULT_TEMPO;
  return { bpm: clampBpm(t.bpm as number), beatAt: t.beatAt as number };
}

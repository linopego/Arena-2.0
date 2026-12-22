export type Estimate = {
  bpm: number;
  /** Secondi trascorsi dall'ultimo battito alla fine dei dati. */
  sinceBeat: number;
  /** 0 = nessun ritmo riconoscibile, 1 = perfettamente regolare. */
  confidence: number;
};

const LOW = 70;
const HIGH = 180;
const BEATS = 4;

/** Quanto cresce l'energia dei bassi da un istante al successivo: i colpi di cassa sono picchi. */
export function onsets(energy: ArrayLike<number>): Float32Array {
  const out = new Float32Array(energy.length);
  for (let i = 1; i < energy.length; i++) {
    out[i] = Math.max(0, Math.log(1e-4 + energy[i]) - Math.log(1e-4 + energy[i - 1]));
  }
  return out;
}

function sample(data: Float32Array, index: number): number {
  const i = Math.floor(index);
  if (i < 0 || i + 1 >= data.length) return 0;
  return data[i] + (data[i + 1] - data[i]) * (index - i);
}

/** Allarga i picchi di pochi campioni: senza, un periodo non intero li farebbe mancare. */
function smooth(data: Float32Array): Float32Array {
  const at = (i: number) => data[i] ?? 0;
  return data.map((v, i) => (at(i - 2) + 2 * at(i - 1) + 3 * v + 2 * at(i + 1) + at(i + 2)) / 9);
}

/** Cerca il tempo con cui i picchi si ripetono. `hop` è la distanza tra i campioni in secondi. */
export function estimateTempo(rawPeaks: Float32Array, hop: number): Estimate | null {
  const peaks = smooth(rawPeaks);
  const n = peaks.length;
  const maxLag = Math.ceil((BEATS * 60) / LOW / hop) + 2;
  if (n < maxLag * 1.5) return null;

  const mean = peaks.reduce((a, b) => a + b, 0) / n;
  const centered = peaks.map((v) => v - mean);
  const variance = centered.reduce((a, v) => a + v * v, 0) / n;
  if (variance < 1e-6) return null;

  const similarity = new Float32Array(maxLag);
  for (let lag = 1; lag < maxLag; lag++) {
    let sum = 0;
    for (let i = lag; i < n; i++) sum += centered[i] * centered[i - lag];
    similarity[lag] = sum / (n - lag) / variance;
  }

  let best = { bpm: 0, score: -Infinity, raw: 0 };
  for (let bpm = LOW; bpm <= HIGH; bpm += 0.25) {
    const period = 60 / bpm / hop;
    let raw = 0;
    let between = 0;
    for (let k = 1; k <= BEATS; k++) {
      raw += sample(similarity, k * period) / BEATS;
      between += sample(similarity, (k - 0.5) * period) / BEATS;
    }
    // Se i colpi cadono uguali anche a metà battito, il tempo vero è il doppio. Un basso in
    // levare però ne lascia sempre un po': conta solo quanto passa l'80% dei colpi sul battito.
    // A parità di tutto preferisce i tempi vicini a 120.
    // Se il doppio sarebbe fuori scala, i colpi a metà sono di sicuro un levare.
    const doubled = bpm * 2 <= HIGH ? Math.max(0, between - 0.8 * raw) : 0;
    const score = (raw - 0.7 * doubled) * Math.exp(-0.25 * Math.log2(bpm / 120) ** 2);
    if (score > best.score) best = { bpm, score, raw };
  }
  if (best.raw <= 0) return null;

  const period = 60 / best.bpm / hop;
  let sinceBeat = 0;
  let strongest = -1;
  for (let offset = 0; offset < period; offset += 0.5) {
    let sum = 0;
    for (let at = n - 1 - offset; at > 0; at -= period) sum += sample(peaks, at);
    if (sum > strongest) {
      strongest = sum;
      sinceBeat = offset * hop;
    }
  }
  return { bpm: best.bpm, sinceBeat, confidence: Math.min(1, best.raw) };
}

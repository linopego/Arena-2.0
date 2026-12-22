import { beatPhase, type Tempo } from "./tempo.ts";

/** Quanto spingono in questo istante, da 0 a 1. `energy` cambia piano: dice se la musica c'è e quanto è piena. */
export type Levels = { bass: number; mid: number; high: number; energy: number };
export const SILENCE: Levels = { bass: 0, mid: 0, high: 0, energy: 0 };

const BANDS = ["bass", "mid", "high"] as const;
type Bands = Record<(typeof BANDS)[number], number>;

/** Sotto questo volume è rumore di fondo, non musica. */
const NOISE = 0.002;
const PEAK_FALL = 8; // secondi
const AVERAGE = 1.5;
const ENERGY = 2;
const RELEASE: Bands = { bass: 0.16, mid: 0.22, high: 0.1 };

/**
 * Trasforma il volume delle tre bande in livelli da 0 a 1. Si regola da solo sul volume
 * dell'ingresso e guarda quanto ogni banda esce dalla propria media, così i colpi si vedono
 * anche sopra un basso continuo.
 */
export function createFollower() {
  const peak: Bands = { bass: 0, mid: 0, high: 0 };
  const average: Bands = { bass: 0, mid: 0, high: 0 };
  let out = { ...SILENCE };
  /** `volumes`: valore efficace di ogni banda. `dt`: secondi dalla chiamata precedente. */
  return (volumes: Bands, dt: number): Levels => {
    const playing = Math.max(volumes.bass, volumes.mid, volumes.high) > NOISE;
    const next = { ...out };
    for (const band of BANDS) {
      const v = volumes[band];
      peak[band] = Math.max(v, peak[band] * Math.exp(-dt / PEAK_FALL), NOISE / 4);
      average[band] += (v - average[band]) * Math.min(1, dt / AVERAGE);
      const floor = average[band] * 0.7;
      const hit = playing ? Math.min(1, Math.max(0, (v - floor) / Math.max(peak[band] - floor, NOISE / 4))) : 0;
      next[band] = Math.max(hit, out[band] * Math.exp(-dt / RELEASE[band]));
    }
    const full = playing ? BANDS.reduce((sum, b) => sum + average[b] / peak[b], 0) / BANDS.length : 0;
    next.energy = out.energy + (Math.min(1, full * 1.6) - out.energy) * Math.min(1, dt / ENERGY);
    return (out = next);
  };
}

/** Senza ascolto si va sui BPM: cassa sul battito, piatti a metà. */
export function beatLevels(tempo: Tempo, now: number): Levels {
  const phase = beatPhase(tempo, now);
  const half = (phase + 0.5) % 1;
  return { bass: Math.exp(-phase * 5), mid: 0.35 + 0.3 * Math.exp(-half * 3), high: 0.7 * Math.exp(-half * 7), energy: 0.8 };
}

const BAR = 4;

/** Battiti che un loop deve durare per restare più vicino possibile alla sua velocità: battute intere, se ci sta. */
export function autoBeats(duration: number, bpm: number, current = 0): number {
  const natural = (duration * bpm) / 60;
  // Un piccolo ritocco dei BPM non deve far saltare il loop da una durata all'altra.
  if (current > 0 && Math.abs(natural - current) <= (current < BAR ? current * 0.45 : BAR * 0.65)) return current;
  if (natural >= BAR * 0.75) return Math.max(BAR, Math.round(natural / BAR) * BAR);
  return natural > 1.5 ? 2 : 1;
}

export type Music = {
  /** I loop si adattano alla musica. */
  on: boolean;
  /** Quanto reagiscono, da 0 a 1. */
  amount: number;
};
export const DEFAULT_MUSIC: Music = { on: false, amount: 0.5 };

export function parseMusic(input: unknown): Music {
  const m = (typeof input === "object" && input !== null ? input : {}) as Partial<Music>;
  const amount = Number.isFinite(m.amount) ? Math.min(1, Math.max(0, m.amount!)) : DEFAULT_MUSIC.amount;
  return { on: m.on === true, amount };
}

/** Oltre questa durata è di solito un filmato, non un loop. */
const LOOP_MAX = 30;

type Followable = { kind: string; over: boolean; duration?: number; follow?: boolean };

/** Se una grafica segue la musica. Dove non si è scelto, solo i loop brevi senza audio proprio. */
export const followsMusic = (clip: Followable, hasSound: boolean) =>
  clip.follow ?? (clip.kind === "video" && !clip.over && !hasSound && !!clip.duration && clip.duration <= LOOP_MAX);

/** Movimento da dare a una grafica: cresce e si accende sui bassi, e nel silenzio resta com'è. */
export function pulse(levels: Levels, amount: number): { scale: number; opacity: number } {
  return { scale: 1 + 0.16 * amount * levels.bass, opacity: 1 - 0.7 * amount * levels.energy * (1 - levels.bass) };
}

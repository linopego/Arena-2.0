import { nextBeat, type Tempo } from "./tempo.ts";

/** Cambio automatico delle grafiche di un bank. `every`: "beats:16" oppure "seconds:30". */
export type Auto = { on: boolean; bank: number; every: string };

export const DEFAULT_AUTO: Auto = { on: false, bank: 0, every: "beats:32" };

export const INTERVALS: [string, string][] = [
  ["beats:8", "8 battiti"],
  ["beats:16", "16 battiti"],
  ["beats:32", "32 battiti"],
  ["beats:64", "64 battiti"],
  ["seconds:10", "10 secondi"],
  ["seconds:30", "30 secondi"],
  ["seconds:60", "1 minuto"],
  ["seconds:300", "5 minuti"],
];

export function parseAuto(input: unknown): Auto {
  const a = (typeof input === "object" && input !== null ? input : {}) as Partial<Auto>;
  return {
    on: a.on === true,
    bank: Number.isInteger(a.bank) && a.bank! >= 0 ? a.bank! : 0,
    every: INTERVALS.some(([value]) => value === a.every) ? a.every! : DEFAULT_AUTO.every,
  };
}

export function nextChange(auto: Auto, tempo: Tempo, now: number): number {
  const [unit, amount] = auto.every.split(":");
  if (unit === "seconds") return now + Number(amount) * 1000;
  // Sul battito più vicino alla durata scelta.
  const beat = 60_000 / tempo.bpm;
  return nextBeat(tempo, 1, now + (Number(amount) - 0.5) * beat);
}

type Item = { id: string; bank: number; slot: number; over: boolean };

/** Grafica successiva del bank, in ordine di posto. I loghi sopra non partecipano. */
export function nextItem<T extends Item>(items: T[], bank: number, onAir: (id: string) => boolean): T | null {
  const list = items.filter((i) => i.bank === bank && !i.over).sort((a, b) => a.slot - b.slot);
  if (list.length === 0) return null;
  const current = list.findIndex((i) => onAir(i.id));
  const next = list[(current + 1) % list.length];
  return current >= 0 && next === list[current] ? null : next;
}

import { usedArea, type ScreenMap } from "./map.ts";

/** Id riservato: manda in onda il pattern di test al posto di un file. */
export const TEST_PATTERN = "test-pattern";

/** Destinazioni speciali; ogni altro valore elenca uno o più schermi, vedi `joinScreens`. */
export const WHOLE = "*tutto";
export const EACH = "*ogni";
export const CANVAS = "*monitor";

const SEPARATOR = "|";

/** Schermi su cui la grafica viene ripetuta; nessuno se è un'unica scena su tutta l'uscita. */
export function targetScreens(map: ScreenMap, target: string): string[] {
  if (target === WHOLE || target === CANVAS) return [];
  const all = map.screens.map((s) => s.name);
  const chosen = target.split(SEPARATOR);
  const found = all.filter((name) => chosen.includes(name));
  // EACH, oppure schermi che non esistono più nella mappa.
  return found.length ? found : all;
}

export function joinScreens(map: ScreenMap, names: string[]): string {
  return map.screens.every((s) => names.includes(s.name)) ? EACH : names.join(SEPARATOR);
}

/**
 * Posizione comune a tutti i loop; vuota = ognuno la sua. `own` ricorda che è stata scelta apposta
 * la posizione propria, e allora la matita non la rende più comune.
 */
export type Placement = { target: string; own: boolean };
export const DEFAULT_PLACEMENT: Placement = { target: "", own: false };

/** Dove va davvero una grafica: i loghi tengono sempre la loro posizione. */
export const placed = (placement: Placement, clip: { target: string; over: boolean }): string =>
  clip.over || !placement.target ? clip.target : placement.target;

export type Play = {
  key: string;
  clipId: string;
  startedAt: number;
  /** Destinazione con cui è stata lanciata. */
  target?: string;
  /** Steso su tutto il monitor, parti non visibili comprese, come fa GrandVJ. */
  canvas?: boolean;
};

/** Contenuti di un livello: uno steso su tutta l'uscita, più quelli dei singoli schermi sopra di lui. */
export type Deck = { base: Play | null; screens: Record<string, Play> };

export type Show = Deck & {
  /** Secondo livello, trasparente, per i loghi sopra i loop. */
  over: Deck;
  /** Istante in cui vale l'ultimo cambio: serve a entrare e uscire insieme sul battito. */
  at: number;
  dimmer: number;
  blackout: boolean;
  /** Volume dei file, da 0 a 1. */
  volume: number;
  fadeMs: number;
  /** I lanci aspettano il prossimo multiplo di questi battiti; 0 = subito. */
  quantize: number;
};

const EMPTY_DECK: Deck = { base: null, screens: {} };
export const EMPTY_SHOW: Show = {
  ...EMPTY_DECK,
  over: EMPTY_DECK,
  at: 0,
  dimmer: 1,
  blackout: false,
  volume: 1,
  fadeMs: 1000,
  quantize: 0,
};

const sameShape = (a: { width: number; height: number }, b: { width: number; height: number }) =>
  Math.abs((a.width * b.height) / (a.height * b.width) - 1) < 0.02;

/**
 * Propone dove mandare un file nuovo guardando nome e proporzioni. Nel dubbio un video o una
 * pagina HTML è un'unica scena per tutta la parete, un'immagine è un logo da ripetere.
 */
export function suggestTarget(
  map: ScreenMap,
  file: { name: string; kind: "video" | "image" | "html"; width: number; height: number },
): string {
  const words = file.name.toUpperCase().split(/[^A-Z0-9]+/);
  const named = map.screens.filter((s) => words.includes(s.name.toUpperCase()));
  if (named.length > 0 && named.length < map.screens.length) return joinScreens(map, named.map((s) => s.name));
  if (file.width > 0 && file.height > 0) {
    if (file.width === map.width && file.height === map.height) return CANVAS;
    if (sameShape(file, usedArea(map))) return WHOLE;
    const matching = map.screens.filter((s) => sameShape(file, s));
    if (matching.length > 0) return joinScreens(map, matching.map((s) => s.name));
  }
  return file.kind === "image" ? EACH : WHOLE;
}

function place(deck: Deck, map: ScreenMap, play: Play, target: string): Deck {
  if (target === WHOLE || target === CANVAS) {
    return { base: { ...play, canvas: target === CANVAS }, screens: {} };
  }
  const names = targetScreens(map, target);
  const plays = Object.fromEntries(names.map((name) => [name, play]));
  // Gli schermi non scelti restano come sono.
  return names.length === map.screens.length
    ? { base: null, screens: plays }
    : { base: deck.base, screens: { ...deck.screens, ...plays } };
}

export function launch(show: Show, map: ScreenMap, started: Play, target: string, over = false): Show {
  const play = { ...started, target };
  const at = play.startedAt;
  if (over) return { ...show, over: place(show.over, map, play, target), at };
  return { ...show, ...place(show, map, play, target), at };
}

const without = (deck: Deck, clipId: string): Deck => ({
  base: deck.base?.clipId === clipId ? null : deck.base,
  screens: Object.fromEntries(Object.entries(deck.screens).filter(([, p]) => p.clipId !== clipId)),
});

export const stopClip = (show: Show, clipId: string): Show => ({
  ...show,
  ...without(show, clipId),
  over: without(show.over, clipId),
  at: 0,
});

export const stopAll = (show: Show): Show => ({ ...show, ...EMPTY_DECK, over: EMPTY_DECK, at: 0 });

export const plays = (show: Show): Play[] =>
  [show, show.over].flatMap((deck) => [...(deck.base ? [deck.base] : []), ...Object.values(deck.screens)]);

export const isOnAir = (show: Show, clipId: string): boolean => plays(show).some((p) => p.clipId === clipId);

/** Manda in onda quanto preparato in prova. Ciò che era già in onda continua senza ripartire. */
export function commit(live: Show, cue: Show, at: number): Show {
  const running = new Map(plays(live).map((p) => [p.key, p]));
  const start = (p: Play): Play => running.get(p.key) ?? { ...p, startedAt: at };
  const deck = (d: Deck): Deck => ({
    base: d.base && start(d.base),
    screens: Object.fromEntries(Object.entries(d.screens).map(([name, p]) => [name, start(p)])),
  });
  return { ...live, ...deck(cue), over: deck(cue.over), at };
}

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const isPlay = (v: unknown): v is Play => {
  const p = v as Play | null;
  return typeof p?.key === "string" && typeof p.clipId === "string" && typeof p.startedAt === "number";
};

function parseDeck(input: unknown): Deck {
  const d = (typeof input === "object" && input !== null ? input : {}) as Partial<Deck>;
  return {
    base: isPlay(d.base) ? d.base : null,
    screens: Object.fromEntries(Object.entries(d.screens ?? {}).filter(([, p]) => isPlay(p))),
  };
}

/** Rilegge lo stato salvato scartando ciò che non è valido. */
export function parseShow(input: unknown): Show {
  const s = (typeof input === "object" && input !== null ? input : {}) as Partial<Show>;
  return {
    ...parseDeck(s),
    over: parseDeck(s.over),
    at: clamp(s.at, 0, Number.MAX_SAFE_INTEGER, 0),
    dimmer: clamp(s.dimmer, 0, 1, EMPTY_SHOW.dimmer),
    blackout: s.blackout === true,
    volume: clamp(s.volume, 0, 1, EMPTY_SHOW.volume),
    fadeMs: clamp(s.fadeMs, 0, 10_000, EMPTY_SHOW.fadeMs),
    quantize: clamp(s.quantize, 0, 64, 0),
  };
}

import { usedArea, type ScreenMap } from "./map.ts";

/** Id riservato: manda in onda il pattern di test al posto di un file. */
export const TEST_PATTERN = "test-pattern";

/** Destinazioni speciali; ogni altro valore è il nome di uno schermo. */
export const WHOLE = "*tutto";
export const EACH = "*ogni";
export const CANVAS = "*monitor";

export type Play = {
  key: string;
  clipId: string;
  startedAt: number;
  /** Steso su tutto il monitor, parti non visibili comprese, come fa GrandVJ. */
  canvas?: boolean;
};

export type Show = {
  /** Contenuto disteso su tutta l'uscita. */
  base: Play | null;
  /** Contenuti dei singoli schermi, sopra la base. */
  screens: Record<string, Play>;
  dimmer: number;
  blackout: boolean;
  fadeMs: number;
};

export const EMPTY_SHOW: Show = { base: null, screens: {}, dimmer: 1, blackout: false, fadeMs: 1000 };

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
  if (named.length === 1) return named[0].name;
  if (file.width > 0 && file.height > 0) {
    if (file.width === map.width && file.height === map.height) return CANVAS;
    if (sameShape(file, usedArea(map))) return WHOLE;
    const matching = map.screens.filter((s) => sameShape(file, s));
    if (matching.length === 1) return matching[0].name;
    if (matching.length > 1) return EACH;
  }
  return file.kind === "image" ? EACH : WHOLE;
}

export function launch(show: Show, map: ScreenMap, play: Play, target: string): Show {
  if (target === WHOLE || target === CANVAS) {
    return { ...show, base: { ...play, canvas: target === CANVAS }, screens: {} };
  }
  if (map.screens.some((s) => s.name === target)) {
    return { ...show, screens: { ...show.screens, [target]: play } };
  }
  // EACH, oppure uno schermo che non esiste più nella mappa.
  return { ...show, base: null, screens: Object.fromEntries(map.screens.map((s) => [s.name, play])) };
}

export function stopClip(show: Show, clipId: string): Show {
  return {
    ...show,
    base: show.base?.clipId === clipId ? null : show.base,
    screens: Object.fromEntries(Object.entries(show.screens).filter(([, p]) => p.clipId !== clipId)),
  };
}

export const stopAll = (show: Show): Show => ({ ...show, base: null, screens: {} });

export const isOnAir = (show: Show, clipId: string): boolean =>
  show.base?.clipId === clipId || Object.values(show.screens).some((p) => p.clipId === clipId);

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const isPlay = (v: unknown): v is Play => {
  const p = v as Play | null;
  return typeof p?.key === "string" && typeof p.clipId === "string" && typeof p.startedAt === "number";
};

/** Rilegge lo stato salvato scartando ciò che non è valido. */
export function parseShow(input: unknown): Show {
  const s = (typeof input === "object" && input !== null ? input : {}) as Partial<Show>;
  return {
    base: isPlay(s.base) ? s.base : null,
    screens: Object.fromEntries(Object.entries(s.screens ?? {}).filter(([, p]) => isPlay(p))),
    dimmer: clamp(s.dimmer, 0, 1, EMPTY_SHOW.dimmer),
    blackout: s.blackout === true,
    fadeMs: clamp(s.fadeMs, 0, 10_000, EMPTY_SHOW.fadeMs),
  };
}

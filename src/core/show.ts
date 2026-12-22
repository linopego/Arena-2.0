import { usedArea, type ScreenMap } from "./map.ts";

/** Id riservato: manda in onda il pattern di test al posto di un file. */
export const TEST_PATTERN = "test-pattern";

/** Destinazioni speciali; ogni altro valore è il nome di uno schermo. */
export const WHOLE = "*tutto";
export const EACH = "*ogni";

export type Play = { key: string; clipId: string; startedAt: number };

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

/** Propone dove mandare un file nuovo guardando le sue dimensioni e il suo nome. */
export function suggestTarget(map: ScreenMap, fileName: string, width: number, height: number): string {
  const sameSize = map.screens.filter((s) => s.width === width && s.height === height);
  if (sameSize.length === 1) return sameSize[0].name;
  const words = fileName.toUpperCase().split(/[^A-Z0-9]+/);
  const named = (sameSize.length ? sameSize : map.screens).find((s) => words.includes(s.name.toUpperCase()));
  if (named) return named.name;
  const area = usedArea(map);
  return area.width === width && area.height === height ? WHOLE : EACH;
}

export function launch(show: Show, map: ScreenMap, play: Play, target: string): Show {
  if (target === WHOLE) return { ...show, base: play, screens: {} };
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

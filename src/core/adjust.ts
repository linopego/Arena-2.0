/** Regolazione a mano di una grafica, in percentuale: 100 e 0 la lasciano com'è. */
export type Adjust = {
  width: number;
  height: number;
  /** Spostamento dal centro, in percentuale dello spazio che la contiene. */
  x: number;
  y: number;
};

/** Per ogni grafica la regolazione comune (chiave vuota) e quelle dei singoli ledwall. */
export type Adjusts = Record<string, Record<string, Adjust>>;

export const COMMON = "";
export const NO_ADJUST: Adjust = { width: 100, height: 100, x: 0, y: 0 };
export const LIMITS: Record<keyof Adjust, [min: number, max: number]> = {
  width: [10, 400],
  height: [10, 400],
  x: [-100, 100],
  y: [-100, 100],
};

export function clampAdjust(input: Partial<Record<keyof Adjust, unknown>> | null): Adjust {
  const value = (name: keyof Adjust) => {
    const n = input?.[name];
    const [min, max] = LIMITS[name];
    return typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : NO_ADJUST[name];
  };
  return { width: value("width"), height: value("height"), x: value("x"), y: value("y") };
}

export const adjustFor = (all: Adjusts, clipId: string, screen: string): Adjust =>
  all[clipId]?.[screen] ?? all[clipId]?.[COMMON] ?? NO_ADJUST;

/** La regolazione comune vale per tutti, quindi cancella quelle dei singoli ledwall. */
export function setAdjust(all: Adjusts, clipId: string, screen: string, adjust: Adjust): Adjusts {
  const value = clampAdjust(adjust);
  return { ...all, [clipId]: screen === COMMON ? { [COMMON]: value } : { ...all[clipId], [screen]: value } };
}

export function parseAdjusts(input: unknown): Adjusts {
  const record = (v: unknown) => Object.entries(typeof v === "object" && v !== null ? v : {});
  return Object.fromEntries(
    record(input).map(([id, screens]) => [id, Object.fromEntries(record(screens).map(([name, a]) => [name, clampAdjust(a)]))]),
  );
}

type Size = { width: number; height: number };

/** Posizione e misura finali della grafica dentro lo spazio `space`. Un file senza misure lo riempie. */
export function mediaRect(space: Size, file: Size, fit: "cover" | "contain" | "fill", adjust: Adjust) {
  let { width, height } = space;
  if (fit !== "fill" && file.width > 0 && file.height > 0) {
    const ratios = [space.width / file.width, space.height / file.height];
    const scale = fit === "cover" ? Math.max(...ratios) : Math.min(...ratios);
    width = file.width * scale;
    height = file.height * scale;
  }
  width *= adjust.width / 100;
  height *= adjust.height / 100;
  return {
    x: space.width * (0.5 + adjust.x / 100) - width / 2,
    y: space.height * (0.5 + adjust.y / 100) - height / 2,
    width,
    height,
  };
}

export type Screen = {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ScreenMap = {
  name: string;
  width: number;
  height: number;
  screens: Screen[];
};

export type MapResult =
  | { ok: true; map: ScreenMap }
  | { ok: false; errors: string[] };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isSize = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const isPosition = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

export function overlaps(a: Screen, b: Screen): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

export type Area = Omit<Screen, "name">;

/** Rettangolo che contiene tutti gli schermi: il resto del canvas non si vede da nessuna parte. */
export function usedArea(map: ScreenMap): Area {
  const x = Math.min(...map.screens.map((s) => s.x));
  const y = Math.min(...map.screens.map((s) => s.y));
  const right = Math.max(...map.screens.map((s) => s.x + s.width));
  const bottom = Math.max(...map.screens.map((s) => s.y + s.height));
  return { x, y, width: right - x, height: bottom - y };
}

/** Controlla una mappa letta dalla configurazione ed elenca tutti gli errori trovati. */
export function parseMap(input: unknown): MapResult {
  if (!isObject(input)) return { ok: false, errors: ["La mappa deve essere un oggetto."] };

  const errors: string[] = [];
  const { width, height } = input;
  const canvasOk = isSize(width) && isSize(height);
  if (!canvasOk) errors.push("Larghezza e altezza del canvas devono essere interi positivi.");

  const rawScreens = Array.isArray(input.screens) ? input.screens : [];
  if (rawScreens.length === 0) errors.push("La mappa deve contenere almeno uno schermo.");

  const screens: Screen[] = [];
  rawScreens.forEach((raw: unknown, i) => {
    const s = isObject(raw) ? raw : {};
    const name = typeof s.name === "string" ? s.name.trim() : "";
    const label = name || `Schermo ${i + 1}`;
    if (!name) errors.push(`${label}: manca il nome.`);
    else if (screens.some((other) => other.name === name)) errors.push(`${label}: nome ripetuto.`);

    if (!isPosition(s.x) || !isPosition(s.y) || !isSize(s.width) || !isSize(s.height)) {
      errors.push(`${label}: posizione e dimensioni devono essere pixel interi.`);
      return;
    }

    const screen: Screen = { name: label, x: s.x, y: s.y, width: s.width, height: s.height };
    if (canvasOk && (screen.x + screen.width > width || screen.y + screen.height > height)) {
      errors.push(`${label}: esce dal canvas ${width}×${height}.`);
    }
    for (const other of screens) {
      if (overlaps(screen, other)) errors.push(`${label}: si sovrappone a ${other.name}.`);
    }
    screens.push(screen);
  });

  if (errors.length > 0 || !canvasOk) return { ok: false, errors };
  const name = typeof input.name === "string" ? input.name : "";
  return { ok: true, map: { name, width, height, screens } };
}

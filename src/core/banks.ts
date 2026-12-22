export type Place = { bank: number; slot: number };
type Placed = Place & { id: string };

export const COLUMNS = 10;
const MIN_ROWS = 3;

export function freeSlot(items: Place[], bank: number, from = 0): number {
  const taken = new Set(items.filter((i) => i.bank === bank).map((i) => i.slot));
  let slot = from;
  while (taken.has(slot)) slot++;
  return slot;
}

/** Posti da mostrare: righe intere, con sempre qualche posto libero in fondo. */
export function slotCount(items: Place[], bank: number): number {
  const last = Math.max(-1, ...items.filter((i) => i.bank === bank).map((i) => i.slot));
  return Math.max(MIN_ROWS, Math.floor((last + 1) / COLUMNS) + 1) * COLUMNS;
}

/** Sposta un elemento; se il posto è occupato i due si scambiano. Restituisce solo i cambiati. */
export function move<T extends Placed>(items: T[], id: string, to: Place): T[] {
  const item = items.find((i) => i.id === id);
  if (!item || (item.bank === to.bank && item.slot === to.slot)) return [];
  const other = items.find((i) => i.bank === to.bank && i.slot === to.slot);
  const moved = { ...item, ...to };
  return other ? [moved, { ...other, bank: item.bank, slot: item.slot }] : [moved];
}

export type Banks = { names: string[]; current: number };
export const DEFAULT_BANKS: Banks = { names: Array.from({ length: 8 }, (_, i) => `Bank ${i + 1}`), current: 0 };

export function parseBanks(input: unknown): Banks {
  const b = (typeof input === "object" && input !== null ? input : {}) as Partial<Banks>;
  const names = Array.isArray(b.names) ? b.names.filter((n) => typeof n === "string") : [];
  if (names.length === 0) return DEFAULT_BANKS;
  const valid = Number.isInteger(b.current) && b.current! >= 0 && b.current! < names.length;
  return { names, current: valid ? b.current! : 0 };
}

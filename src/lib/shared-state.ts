import { useSyncExternalStore } from "react";
import defaultMap from "../../config/mappa.json";
import { parseMap, type ScreenMap } from "@/core/map";
import { parseAdjusts, type Adjusts } from "@/core/adjust";
import { DEFAULT_AUTO, parseAuto } from "@/core/auto";
import { DEFAULT_BANKS, parseBanks } from "@/core/banks";
import { DEFAULT_MUSIC, parseMusic } from "@/core/music";
import { DEFAULT_PLACEMENT, EMPTY_SHOW, parseShow, type Placement, type Show } from "@/core/show";
import { DEFAULT_TEMPO, parseTempo } from "@/core/tempo";

/** Comandi del pannello che si possono assegnare a un pad, a un tasto o a un cursore MIDI. */
export const CONTROL_NAMES = {
  blackout: "Blackout",
  tap: "Tap tempo",
  send: "Manda in onda la prova",
  stop: "Togli tutto",
  previousBank: "Bank precedente",
  nextBank: "Bank successivo",
  dimmer: "Luminosità",
};
export type ControlName = keyof typeof CONTROL_NAMES;
export type ControlPads = Partial<Record<ControlName, string>>;

/**
 * Valore salvato in localStorage e condiviso tra le finestre dello stesso browser:
 * il pannello lo scrive, l'uscita riceve l'evento "storage". Resta dopo una ricarica.
 */
function sharedState<T>(key: string, fallback: T, parse: (raw: unknown) => T) {
  const listeners = new Set<() => void>();
  let cachedText: string | null = null;
  let cached = fallback;

  const get = (): T => {
    const text = localStorage.getItem(key);
    if (text !== cachedText) {
      cachedText = text;
      try {
        cached = text === null ? fallback : parse(JSON.parse(text));
      } catch {
        cached = fallback;
      }
    }
    return cached;
  };

  const subscribe = (listener: () => void) => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key || e.key === null) listener();
    };
    listeners.add(listener);
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  const set = (value: T) => {
    localStorage.setItem(key, JSON.stringify(value));
    listeners.forEach((l) => l());
  };

  return {
    get,
    subscribe,
    set,
    /** Scrive un valore di provenienza esterna, dopo averlo controllato. */
    restore: (raw: unknown) => set(parse(raw)),
    use: () => useSyncExternalStore(subscribe, get, () => fallback),
  };
}

export const showState = sharedState<Show>("regia.show", EMPTY_SHOW, parseShow);
/** Prova: `show` è vuoto finché non si tocca nulla, e allora la prova segue ciò che è in onda. */
export type Cue = { on: boolean; show: Show | null };
export const cueState = sharedState<Cue>("regia.cue", { on: false, show: null }, (raw) => {
  const { on, show } = (raw ?? {}) as Partial<Cue>;
  return { on: on === true, show: on === true && show ? parseShow(show) : null };
});

/** Posizione che vale per tutti i loop lanciati da qui in poi. */
export const placementState = sharedState<Placement>("regia.placement", DEFAULT_PLACEMENT, (raw) => {
  const { target, own } = (raw ?? {}) as Partial<Placement>;
  return { target: typeof target === "string" ? target : "", own: own === true };
});

/** Regolazioni a mano: stanno qui e non nei file, così l'uscita le segue mentre si muove il cursore. */
export const adjustState = sharedState<Adjusts>("regia.adjust", {}, parseAdjusts);

export const autoState = sharedState("regia.auto", DEFAULT_AUTO, parseAuto);
/** Uscita audio scelta; id vuoto = quella predefinita di Windows. */
export const sinkState = sharedState("regia.sink", { id: "", label: "" }, (raw) => {
  const { id, label } = (raw ?? {}) as Record<string, unknown>;
  return { id: typeof id === "string" ? id : "", label: typeof label === "string" ? label : "" };
});
/** Quando è stata fatta l'ultima copia di sicurezza; 0 = mai. */
export const backupState = sharedState("regia.backup", 0, (raw) => (Number.isFinite(raw) ? (raw as number) : 0));
/** I loop che seguono la musica, e quanto. */
export const musicState = sharedState("regia.music", DEFAULT_MUSIC, parseMusic);
export const tempoState = sharedState("regia.tempo", DEFAULT_TEMPO, parseTempo);
export const banksState = sharedState("regia.banks", DEFAULT_BANKS, parseBanks);
export const controlPads = sharedState<ControlPads>("regia.pads", {}, (raw) => {
  const entries = Object.entries(raw ?? {}).filter(([k, v]) => k in CONTROL_NAMES && typeof v === "string");
  return Object.fromEntries(entries) as ControlPads;
});
export const pinState = sharedState("regia.pin", "", (raw) => (typeof raw === "string" ? raw : ""));

export const mapState = sharedState<ScreenMap>("regia.map-led", defaultMap, (raw) => {
  const result = parseMap(raw);
  return result.ok ? result.map : defaultMap;
});

/** Dimensioni vere della finestra di uscita, scritte dall'uscita stessa. */
export type OutputInfo = { width: number; height: number; full: boolean; soundBlocked: boolean; sinkFailed: boolean };
const NO_OUTPUT: OutputInfo = { width: 0, height: 0, full: false, soundBlocked: false, sinkFailed: false };
export const outputInfo = sharedState<OutputInfo>("regia.output", NO_OUTPUT, (raw) => ({ ...NO_OUTPUT, ...(raw as object) }));

/** Anteprima spenta, per lasciare tutta la potenza del PC ai ledwall. */
export const previewOffState = sharedState("regia.preview-off", false, (raw) => raw === true);

/** Mostra sull'uscita la griglia di misura al posto dello show. */
export const measureState = sharedState("regia.measure", false, (raw) => raw === true);

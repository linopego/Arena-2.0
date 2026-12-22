import { useSyncExternalStore } from "react";
import defaultMap from "../../config/mappa.json";
import { parseMap, type ScreenMap } from "@/core/map";
import { EMPTY_SHOW, parseShow, type Show } from "@/core/show";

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

  return {
    get,
    subscribe,
    set(value: T) {
      localStorage.setItem(key, JSON.stringify(value));
      listeners.forEach((l) => l());
    },
    use: () => useSyncExternalStore(subscribe, get, () => fallback),
  };
}

export const showState = sharedState<Show>("regia.show", EMPTY_SHOW, parseShow);

export const mapState = sharedState<ScreenMap>("regia.map", defaultMap, (raw) => {
  const result = parseMap(raw);
  return result.ok ? result.map : defaultMap;
});

import { useEffect, useState } from "react";

/** Finché l'uscita è aperta tiene questo lock: il pannello lo usa per sapere se c'è. */
export const OUTPUT_LOCK = "regia-output";

type ScreenDetails = { screens: Screen[]; currentScreen: Screen };
type PlacedScreen = Screen & { availLeft: number; availTop: number };

/** Apre l'uscita sul secondo monitor, se il browser permette di sapere dov'è. */
export async function openOutput(): Promise<string | null> {
  let place = "width=1280,height=400";
  const api = (window as { getScreenDetails?: () => Promise<ScreenDetails> }).getScreenDetails;
  if (api) {
    try {
      const { screens, currentScreen } = await api.call(window);
      const other = screens.find((s) => s !== currentScreen) as PlacedScreen | undefined;
      if (other) place = `left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight}`;
    } catch {
      // Permesso negato: la finestra si sposta a mano.
    }
  }
  const win = window.open("/output", "regia-output", `popup,${place}`);
  return win ? null : "Il browser ha bloccato la finestra dell'uscita. Premi di nuovo o consenti i popup per questo sito.";
}

export function useOutputOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = async () => {
      const locks = await navigator.locks?.query();
      setOpen(locks?.held?.some((l) => l.name === OUTPUT_LOCK) ?? false);
    };
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, []);
  return open;
}

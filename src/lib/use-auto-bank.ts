import { useEffect } from "react";
import { nextChange, nextItem } from "@/core/auto";
import { TEST_PATTERN, isOnAir, launch, placed } from "@/core/show";
import { nextBeat } from "@/core/tempo";
import { listClips } from "./clips";
import { autoState, mapState, placementState, showState, tempoState } from "./shared-state";

const LEAD = 700; // ms di anticipo, per caricare il file prima del cambio

/**
 * Cambia grafica da solo. Lavora nella finestra di uscita, sempre visibile: Chrome rallenta
 * i timer di quelle nascoste, come il pannello ridotto a icona.
 */
export function useAutoBank(active: boolean) {
  const auto = autoState.use();

  useEffect(() => {
    if (!active || !auto.on) return;
    let timer = 0;
    let stopped = false;
    let lastChange = showState.get().at;

    const schedule = (from: number) => {
      clearTimeout(timer);
      const at = nextChange(auto, tempoState.get(), from);
      timer = window.setTimeout(() => change(at), Math.max(0, at - Date.now() - LEAD));
    };

    const change = async (planned: number) => {
      const clips = await listClips().catch(() => []);
      if (stopped) return;
      const show = showState.get();
      const tempo = tempoState.get();
      // Il tempo può essersi corretto durante l'attesa.
      const at = auto.every.startsWith("beats") ? nextBeat(tempo, 1, planned - 30_000 / tempo.bpm) : planned;
      const latest = [show.base, ...Object.values(show.screens)].reduce(
        (a, b) => (b && (!a || b.startedAt >= a.startedAt) ? b : a),
        null,
      );
      const next = nextItem(clips, auto.bank, (id) => id === latest?.clipId);
      if (next && !isOnAir(show, TEST_PATTERN)) {
        lastChange = at;
        showState.set(launch(show, mapState.get(), { key: crypto.randomUUID(), clipId: next.id, startedAt: at }, placed(placementState.get(), next)));
      }
      schedule(at);
    };

    // Un lancio a mano resta in onda per tutta la durata scelta.
    const unsubscribe = showState.subscribe(() => {
      const { at } = showState.get();
      if (at === 0 || at === lastChange) return;
      lastChange = at;
      schedule(at);
    });
    const { base, screens } = showState.get();
    if (base || Object.keys(screens).length) schedule(Date.now());
    else change(Date.now()); // sala vuota: si parte subito
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [active, auto]);
}

import { useSyncExternalStore } from "react";

/** A che punto è un video in onda, in secondi del file. */
export type Position = {
  id: string;
  time: number;
  duration: number;
  /** Fotogrammi al secondo davvero mostrati e percentuale di quelli persi, negli ultimi secondi. */
  fps: number | null;
  lost: number;
};
type Report = { preview: boolean; positions: Position[] };

const CHANNEL = "regia.positions";
const EVERY = 200; // ms

/** Usato dall'uscita e dall'anteprima: comunica al pannello dove sono arrivati i video. */
export function reportPositions(preview: boolean, read: () => Position[]): () => void {
  const channel = new BroadcastChannel(CHANNEL);
  const timer = setInterval(() => channel.postMessage({ preview, positions: read() } satisfies Report), EVERY);
  return () => {
    clearInterval(timer);
    channel.close();
  };
}

let current = new Map<string, Position>();
let outputSeen = -Infinity;
const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  channel ??= new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }: MessageEvent<Report>) => {
    // Con l'uscita aperta conta solo lei; l'anteprima serve quando è chiusa.
    if (!data.preview) outputSeen = performance.now();
    else if (performance.now() - outputSeen < 1000) return;
    current = new Map(data.positions.map((p) => [p.id, p]));
    listeners.forEach((l) => l());
  };
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      channel?.close();
      channel = null;
    }
  };
}

export const usePosition = (id: string): Position | null =>
  useSyncExternalStore(subscribe, () => current.get(id) ?? null, () => null);

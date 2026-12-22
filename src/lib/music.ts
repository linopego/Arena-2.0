import { beatLevels, type Levels } from "@/core/music";
import { colorsOf } from "@/core/visuals";
import { musicState, tempoState } from "./shared-state";

const CHANNEL = "regia.music";
const STALE = 400; // ms

let sender: BroadcastChannel | null = null;
/** Dal pannello, che ascolta, a tutte le finestre. */
export function sendLevels(levels: Levels) {
  sender ??= new BroadcastChannel(CHANNEL);
  sender.postMessage(levels);
  heard = levels;
  heardAt = performance.now();
}

let heard: Levels | null = null;
let heardAt = -Infinity;
let receiver: BroadcastChannel | null = null;
const users = new Set<(levels: Levels) => void>();
let frame = 0;

function tick() {
  frame = requestAnimationFrame(tick);
  // Chi non ascolta la musica si muove comunque, sui BPM impostati.
  const raw = heard && performance.now() - heardAt < STALE ? heard : beatLevels(tempoState.get(), Date.now());
  users.forEach((use) => use(raw));
}

/** Chiama `use` a ogni fotogramma con i livelli della musica. */
export function onLevels(use: (levels: Levels) => void): () => void {
  users.add(use);
  if (users.size === 1) {
    receiver = new BroadcastChannel(CHANNEL);
    receiver.onmessage = ({ data }: MessageEvent<Levels>) => {
      heard = data;
      heardAt = performance.now();
    };
    frame = requestAnimationFrame(tick);
  }
  return () => {
    if (!users.delete(use) || users.size > 0) return;
    cancelAnimationFrame(frame);
    receiver?.close();
    receiver = null;
  };
}

/** Livelli per le pagine animate, più forti o più deboli secondo il cursore. */
export function strengthened(levels: Levels): Levels {
  const gain = 2 * musicState.get().amount;
  const up = (n: number) => Math.min(1, n * gain);
  return { bass: up(levels.bass), mid: up(levels.mid), high: up(levels.high), energy: up(levels.energy) };
}

/** Tiene informata una pagina animata su tempo, musica e colori. */
export function connectPage(page: HTMLIFrameElement, { colors, preview }: { colors?: string; preview: boolean }): () => void {
  const send = (message: object) => page.contentWindow?.postMessage(message, "*");
  const sendTempo = () => send({ type: "regia:tempo", ...tempoState.get() });
  const greet = () => {
    send({ type: "regia:visual", colors: colorsOf(colors), preview });
    sendTempo();
  };
  page.addEventListener("load", greet);
  greet();
  const stops = [tempoState.subscribe(sendTempo), onLevels((levels) => send({ type: "regia:music", ...strengthened(levels) }))];
  return () => {
    page.removeEventListener("load", greet);
    stops.forEach((stop) => stop());
  };
}

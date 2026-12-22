import { useCallback, useEffect, useRef, useState } from "react";

export type MidiStatus = "off" | "on" | "denied" | "unsupported";

/** "n9:36" = nota 36 sul canale 10; "c0:7" = cursore 7 sul canale 1; "k:A" = tasto A del computer. */
export const isSlider = (key: string) => key.startsWith("c");

const KEY_NAMES: Record<string, string> = {
  " ": "Spazio",
  Enter: "Invio",
  Backspace: "Cancella",
  Delete: "Canc",
  ArrowUp: "Freccia su",
  ArrowDown: "Freccia giù",
  ArrowLeft: "Freccia sinistra",
  ArrowRight: "Freccia destra",
};

export function padLabel(key: string): string {
  if (key.startsWith("k:")) return `Tasto ${KEY_NAMES[key.slice(2)] ?? key.slice(2)}`;
  const [channel, number] = key.slice(1).split(":");
  return `${isSlider(key) ? "Cursore" : "Pad"} ${number}${channel === "9" ? "" : ` (can. ${Number(channel) + 1})`}`;
}

/** Riceve note e cursori da tutti i controller MIDI collegati. `value` va da 0 a 1. */
export function useMidi(onInput: (key: string, value: number) => void) {
  const [status, setStatus] = useState<MidiStatus>("off");
  const [devices, setDevices] = useState<string[]>([]);
  const callback = useRef(onInput);
  const access = useRef<MIDIAccess | null>(null);
  useEffect(() => {
    callback.current = onInput;
  });

  const connect = useCallback(async () => {
    if (!navigator.requestMIDIAccess) return setStatus("unsupported");
    if (access.current) return;
    try {
      const midi = await navigator.requestMIDIAccess();
      access.current = midi;
      const listen = () => {
        const inputs = [...midi.inputs.values()].filter((i) => i.state === "connected");
        for (const input of inputs) {
          input.onmidimessage = ({ data }) => {
            if (!data || data.length < 3) return;
            const kind = data[0] & 0xf0;
            const channel = data[0] & 0x0f;
            if (kind === 0x90 && data[2] > 0) callback.current(`n${channel}:${data[1]}`, data[2] / 127);
            if (kind === 0xb0) callback.current(`c${channel}:${data[1]}`, data[2] / 127);
          };
        }
        setDevices(inputs.map((i) => i.name ?? "Controller MIDI"));
      };
      midi.onstatechange = listen;
      listen();
      setStatus("on");
    } catch {
      setStatus("denied");
    }
  }, []);

  useEffect(() => {
    // Con il permesso già dato si ricollega da solo all'apertura del pannello.
    navigator.permissions
      ?.query({ name: "midi" as PermissionName })
      .then((p) => (p.state === "granted" ? connect() : undefined))
      .catch(() => {});
    return () => {
      access.current?.inputs.forEach((i) => (i.onmidimessage = null));
    };
  }, [connect]);

  return { status, devices, connect };
}

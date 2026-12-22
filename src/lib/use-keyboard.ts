import { useEffect, useRef } from "react";

const CHANNEL = "regia.keys";
const RESERVED = ["Escape", "Tab", "Dead", "Unidentified", "Process", "F5", "F11", "F12"];
const MODIFIERS = ["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "NumLock", "ScrollLock"];

/** "k:A" = tasto A; null se il tasto serve ad altro o si sta scrivendo in un campo. */
function keyOf(e: KeyboardEvent): string | null {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return null;
  if (RESERVED.includes(e.key) || MODIFIERS.includes(e.key)) return null;
  if (e.target instanceof Element && e.target.closest("input:not([type=range]), select, textarea")) return null;
  return `k:${e.key.length === 1 ? e.key.toUpperCase() : e.key}`;
}

/** Tasti premuti sul pannello, o sull'uscita quando è lei la finestra attiva. `onKey` dice se il tasto è usato. */
export function useKeyboard(onKey: (key: string) => boolean) {
  const callback = useRef(onKey);
  useEffect(() => {
    callback.current = onKey;
  });
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e) => callback.current(String(e.data));
    const onKeyDown = (e: KeyboardEvent) => {
      const key = keyOf(e);
      if (key && callback.current(key)) e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      channel.close();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}

/** Usato dall'uscita: gira i tasti al pannello. */
export function forwardKeys(signal: AbortSignal) {
  const channel = new BroadcastChannel(CHANNEL);
  signal.addEventListener("abort", () => channel.close());
  window.addEventListener(
    "keydown",
    (e) => {
      const key = keyOf(e);
      if (key) channel.postMessage(key);
    },
    { signal },
  );
}

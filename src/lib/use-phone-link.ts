import { useEffect, useRef, useState } from "react";

const SERVER = "http://127.0.0.1:8787";

export type PhoneCommand =
  | { k: "toggle"; id: string }
  | { k: "blackout"; on: boolean }
  | { k: "dimmer"; value: number }
  | { k: "tap"; at: number }
  | { k: "stop" };

export type PhoneStatus = "off" | "searching" | "wrong-pin" | "on";

/** Accetta dal telefono solo comandi ben formati. */
export function parseCommand(input: unknown): PhoneCommand | null {
  const c = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  if (c.k === "toggle" && typeof c.id === "string") return { k: "toggle", id: c.id };
  if (c.k === "blackout" && typeof c.on === "boolean") return { k: "blackout", on: c.on };
  if (c.k === "dimmer" && Number.isFinite(c.value)) {
    return { k: "dimmer", value: Math.min(1, Math.max(0, c.value as number)) };
  }
  if (c.k === "tap" && Number.isFinite(c.at)) return { k: "tap", at: c.at as number };
  if (c.k === "stop") return { k: "stop" };
  return null;
}

/** Collega il pannello al programma telecomando.mjs che gira su questo computer. */
export function usePhoneLink(pin: string, library: unknown, state: unknown, onCommand: (c: PhoneCommand) => void) {
  const [status, setStatus] = useState<PhoneStatus>("off");
  const [phones, setPhones] = useState(0);
  const [addresses, setAddresses] = useState<string[]>([]);
  const callback = useRef(onCommand);
  useEffect(() => {
    callback.current = onCommand;
  });

  useEffect(() => {
    if (!pin) return setStatus("off");
    const abort = new AbortController();
    let retry = 0;

    const connect = async () => {
      try {
        const res = await fetch(`${SERVER}/panel`, { headers: { authorization: `Bearer ${pin}` }, signal: abort.signal });
        if (res.status === 401) return setStatus("wrong-pin");
        if (!res.ok) throw new Error(String(res.status));
        const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
        let text = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += value;
          const lines = text.split("\n");
          text = lines.pop()!;
          for (const line of lines.filter(Boolean)) {
            const message = JSON.parse(line);
            if (message.t === "hello") {
              setAddresses(message.addresses);
              setPhones(message.phones);
              setStatus("on");
            }
            if (message.t === "phones") setPhones(message.count);
            if (message.t === "cmd") {
              const command = parseCommand(message.cmd);
              if (command) callback.current(command);
            }
          }
        }
      } catch {
        // Programma non avviato o chiuso: si riprova.
      }
      if (abort.signal.aborted) return;
      setStatus("searching");
      retry = window.setTimeout(connect, 3000);
    };

    setStatus("searching");
    connect();
    return () => {
      abort.abort();
      clearTimeout(retry);
    };
  }, [pin]);

  usePublish("/library", pin, status, library);
  usePublish("/state", pin, status, state);
  return { status, phones, addresses };
}

/** Manda sempre l'ultimo valore, un invio alla volta. */
function usePublish(path: string, pin: string, status: PhoneStatus, value: unknown) {
  const body = JSON.stringify(value);
  const latest = useRef(body);
  const busy = useRef(false);
  useEffect(() => {
    latest.current = body;
    if (status !== "on" || busy.current) return;
    busy.current = true;
    (async () => {
      let sent = "";
      while (sent !== latest.current) {
        sent = latest.current;
        await fetch(SERVER + path, {
          method: "POST",
          headers: { authorization: `Bearer ${pin}`, "content-type": "application/json" },
          body: sent,
        }).catch(() => {});
      }
      busy.current = false;
    })();
  }, [path, pin, status, body]);
}

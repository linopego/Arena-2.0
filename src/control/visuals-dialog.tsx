"use client";

import { useEffect, useRef, useState } from "react";
import { VISUALS, visualPage } from "@/core/visuals";
import { connectPage } from "@/lib/music";
import { Dialog } from "./dialog";

export type NewVisual = { id: string; name: string; thumb: string | null };

/** Chiede alla pagina un'immagine di sé, da mostrare nella griglia. */
function snapshot(frame: HTMLIFrameElement): Promise<string | null> {
  return new Promise((resolve) => {
    const done = (image: string | null) => {
      window.removeEventListener("message", listen);
      clearTimeout(timer);
      resolve(image);
    };
    const listen = ({ source, data }: MessageEvent) => {
      if (source !== frame.contentWindow || data?.type !== "regia:thumb") return;
      done(typeof data.image === "string" && data.image.startsWith("data:image/") ? data.image : null);
    };
    const timer = setTimeout(() => done(null), 1500);
    window.addEventListener("message", listen);
    frame.contentWindow?.postMessage({ type: "regia:thumb" }, "*");
  });
}

function Live({ id, name, onFrame }: { id: string; name: string; onFrame: (el: HTMLIFrameElement | null) => void }) {
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    onFrame(ref.current);
    return connectPage(ref.current!, { preview: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <iframe ref={ref} title={name} sandbox="allow-scripts" srcDoc={visualPage(id)!} tabIndex={-1} className="pointer-events-none h-24 w-full rounded-md bg-black" />
  );
}

export function VisualsDialog({ onAdd, onClose }: { onAdd: (visuals: NewVisual[], newBank: boolean) => Promise<void>; onClose: () => void }) {
  const frames = useRef<Record<string, HTMLIFrameElement | null>>({});
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<string[]>([]);

  const add = async (ids: string[], newBank: boolean) => {
    setBusy(true);
    const visuals = await Promise.all(
      VISUALS.filter((v) => ids.includes(v.id)).map(async ({ id, name }) => {
        const frame = frames.current[id];
        return { id, name, thumb: frame && (await snapshot(frame)) };
      }),
    );
    await onAdd(visuals, newBank);
    setAdded((old) => [...old, ...ids]);
    setBusy(false);
    if (newBank) onClose();
  };

  return (
    <Dialog title="Visual a ritmo" onClose={onClose}>
      <p className="mb-4 text-sm text-neutral-300">
        Si muovono da soli con bassi, voci e acuti quando è acceso Ascolta la musica, altrimenti sui BPM impostati.
        Dalla matita ne scegli i colori.
      </p>
      <ul className="grid grid-cols-2 gap-3">
        {VISUALS.map(({ id, name }) => (
          <li key={id} className="rounded-lg bg-neutral-800 p-2">
            <Live id={id} name={name} onFrame={(el) => (frames.current[id] = el)} />
            <div className="mt-2 flex items-center justify-between pl-1 text-sm">
              {name}
              <button className="btn py-1.5" disabled={busy} aria-label={`Aggiungi ${name}`} onClick={() => add([id], false)}>
                {added.includes(id) ? "Aggiunto" : "Aggiungi"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <button className="btn btn-primary mt-4 w-full" disabled={busy} onClick={() => add(VISUALS.map((v) => v.id), true)}>
        Aggiungili tutti in un bank nuovo
      </button>
    </Dialog>
  );
}

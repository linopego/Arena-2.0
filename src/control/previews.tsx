"use client";

import { usedArea, type ScreenMap } from "@/core/map";
import { sendCue } from "@/lib/actions";
import { cueState } from "@/lib/shared-state";

function Screen({ title, src, ratio, outline }: { title: string; src: string; ratio: string; outline: string }) {
  return (
    <figure className="flex min-w-0 flex-1 flex-col gap-1">
      <figcaption className="text-xs text-neutral-400">{title}</figcaption>
      <iframe
        src={src}
        title={title}
        tabIndex={-1}
        className={`pointer-events-none max-h-[34vh] w-full bg-black outline ${outline}`}
        style={{ aspectRatio: ratio }}
      />
    </figure>
  );
}

/** Ciò che è in onda e, quando si prova, ciò che sta per andarci. */
export function Previews({ map }: { map: ScreenMap }) {
  const cue = cueState.use();
  const area = usedArea(map);
  const ratio = `${area.width} / ${area.height}`;

  return (
    <div className="panel flex flex-1 flex-col justify-center gap-2 p-3">
      <div className="flex gap-3">
        <Screen title="In onda" src="/output?fit=1" ratio={ratio} outline="outline-red-900" />
        {cue.on && <Screen title="In prova" src="/output?fit=1&cue=1" ratio={ratio} outline="outline-amber-500" />}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <button className="btn py-2" aria-pressed={cue.on} onClick={() => cueState.set({ on: !cue.on, show: null })}>
          {cue.on ? "Esci dalla prova" : "Prova prima di mandare in onda"}
        </button>
        {cue.on && (
          <>
            <button className="btn py-2" disabled={!cue.show} onClick={() => cueState.set({ on: true, show: null })}>
              Ricomincia
            </button>
            <span className="ml-auto text-neutral-400">
              {cue.show ? "Pronta" : "Premi le grafiche: in sala non cambia nulla"}
            </span>
            <button
              className="rounded-lg bg-amber-500 px-5 py-2 font-semibold text-black hover:bg-amber-400 disabled:opacity-40"
              disabled={!cue.show}
              onClick={sendCue}
            >
              Manda in onda
            </button>
          </>
        )}
      </div>
    </div>
  );
}

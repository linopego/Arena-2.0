"use client";

import { usedArea, type ScreenMap } from "@/core/map";
import { sendCue } from "@/lib/actions";
import { cueState, placementState, previewOffState } from "@/lib/shared-state";
import { TargetPicker } from "./target-picker";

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

/** Posizione comune: finché è impostata, ogni loop lanciato va lì, qualunque sia la sua. */
function CommonPlacement({ map }: { map: ScreenMap }) {
  const { target } = placementState.use();
  return (
    <div className={`flex min-w-0 items-center gap-2 rounded-lg ${target ? "text-sky-300" : "text-neutral-400"}`}>
      <span className="shrink-0">I prossimi loop vanno</span>
      <TargetPicker
        map={map}
        label="I prossimi loop vanno"
        own="Ognuno dove è impostato"
        target={target}
        onChange={(next) => placementState.set({ target: next, own: next === "" })}
      />
    </div>
  );
}

/** Ciò che è in onda e, quando si prova, ciò che sta per andarci. */
export function Previews({ map }: { map: ScreenMap }) {
  const cue = cueState.use();
  const off = previewOffState.use();
  const area = usedArea(map);
  const ratio = `${area.width} / ${area.height}`;

  return (
    <div className="panel flex flex-1 flex-col justify-center gap-2 p-3">
      <div className="flex gap-3">
        {off ? (
          <p className="flex-1 py-4 text-sm text-neutral-400">Anteprima spenta: sui ledwall va tutto come prima.</p>
        ) : (
          <Screen title="In onda" src="/output?fit=1" ratio={ratio} outline="outline-red-900" />
        )}
        {cue.on && <Screen title="In prova" src="/output?fit=1&cue=1" ratio={ratio} outline="outline-amber-500" />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button className="btn py-2" aria-pressed={cue.on} onClick={() => cueState.set({ on: !cue.on, show: null })}>
          {cue.on ? "Esci dalla prova" : "Prova prima di mandare in onda"}
        </button>
        <button className="btn py-2" aria-pressed={off} onClick={() => previewOffState.set(!off)}>
          {off ? "Accendi anteprima" : "Spegni anteprima"}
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
        {!cue.on && <div className="ml-auto"><CommonPlacement map={map} /></div>}
      </div>
      {cue.on && <div className="flex text-sm"><CommonPlacement map={map} /></div>}
    </div>
  );
}

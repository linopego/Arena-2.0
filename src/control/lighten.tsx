"use client";

import type { Clip } from "@/lib/clips";
import { cancelLighten, isHeavy, lightenClip, useLighten } from "@/lib/lighten";
import { usePosition } from "@/lib/positions";

/** Pulsante e avanzamento per rifare un video troppo pesante a misura di ledwall. */
export function Lighten({ clip, onSaved }: { clip: Clip; onSaved: (clip: Clip) => Promise<void> }) {
  const job = useLighten();
  const position = usePosition(clip.id);
  const running = !!job && !job.done && !job.error;
  const mine = job?.clipId === clip.id;

  if (running) {
    return (
      <div className="flex w-full items-center gap-3 text-sm" role="status">
        <span className="tabular-nums">Alleggerisco {mine ? "il video" : `"${job.name}"`}: {job.progress}%</span>
        <progress className="h-2 flex-1 accent-red-500" max={100} value={job.progress} />
        <span className="text-xs text-neutral-400">Lascia aperta questa finestra.</span>
        <button className="btn py-1.5" onClick={cancelLighten}>Annulla</button>
      </div>
    );
  }
  if (mine && job.done) {
    return <p role="status" className="w-full text-sm text-green-400">Video alleggerito. Se è in onda, è già quello nuovo.</p>;
  }
  if (!isHeavy(clip) && !(position && position.lost > 5) && !(mine && job.error)) return null;
  return (
    <div className="flex w-full flex-wrap items-center gap-3 text-sm">
      <button className="btn border-amber-500" onClick={() => lightenClip(clip, onSaved)}>Alleggerisci</button>
      {mine && job.error ? (
        <span role="alert" className="text-red-300">
          Non riuscito ({job.error}): il video è rimasto com&apos;era. Convertilo con HandBrake, scelta Fast 1080p30.
        </span>
      ) : (
        <span className="text-xs text-neutral-400">
          Lo rifà a misura di ledwall e lo sostituisce qui. Il file originale nel computer non cambia. Può volerci qualche minuto.
        </span>
      )}
    </div>
  );
}

"use client";

import { usePosition } from "@/lib/positions";

export function formatTime(seconds: number): string {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Fluidità reale sui ledwall del video in onda. */
export function Smoothness({ id }: { id: string }) {
  const position = usePosition(id);
  if (!position?.fps) return null;
  const lost = Math.round(position.lost);
  return (
    <p className={`w-full text-xs tabular-nums ${lost > 5 ? "text-amber-200" : "text-neutral-400"}`}>
      Fluidità: {Math.round(position.fps)} fotogrammi al secondo, {lost}% persi.
      {lost > 5 && " Il file è pesante per questo PC: spegni l'anteprima o fattelo dare in MP4 H.264, 1920 di larghezza, 30 fotogrammi."}
    </p>
  );
}

/** Durata del video e, se è in onda, punto a cui è arrivato. */
export function PlayTime({ id, duration }: { id: string; duration: number }) {
  const position = usePosition(id);
  const total = duration || (Number.isFinite(position?.duration) ? position!.duration : 0);
  if (!total) return null;
  // Arrotondata, una durata di 7,98 secondi si legge 0:08.
  const length = formatTime(Math.max(1, Math.round(total)));

  return (
    <>
      <span className="pointer-events-none absolute right-1 top-11 rounded bg-black/80 px-1.5 text-[11px] tabular-nums text-neutral-100">
        {position ? `${formatTime(position.time)} / ${length}` : length}
      </span>
      {position && (
        <span className="pointer-events-none absolute inset-x-0 top-16 h-1 bg-neutral-700">
          <span className="block h-full bg-red-500" style={{ width: `${Math.min(100, (position.time / total) * 100)}%` }} />
        </span>
      )}
    </>
  );
}

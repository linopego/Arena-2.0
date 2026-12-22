"use client";

import { useState } from "react";
import { COMMON, LIMITS, NO_ADJUST, adjustFor, setAdjust, type Adjust } from "@/core/adjust";
import { adjustState } from "@/lib/shared-state";

const FIELDS: [keyof Adjust, string][] = [
  ["width", "Larghezza"],
  ["height", "Altezza"],
  ["x", "Sposta di lato"],
  ["y", "Sposta su e giù"],
];

/** Misure decise a mano. `walls` sono i ledwall su cui la grafica si ripete: ognuno può avere le sue. */
export function AdjustPanel({ clipId, walls }: { clipId: string; walls: string[] }) {
  const all = adjustState.use();
  const [picked, setPicked] = useState(COMMON);
  const [locked, setLocked] = useState(false);

  // Con un ledwall solo si modifica ciò che si vede: la sua regolazione, se ne ha una.
  const only = walls.length === 1 && all[clipId]?.[walls[0]] ? walls[0] : COMMON;
  const screen = walls.length > 1 && walls.includes(picked) ? picked : only;
  const adjust = adjustFor(all, clipId, screen);

  const change = (name: keyof Adjust, value: number) => {
    if (!Number.isFinite(value)) return;
    const next = { ...adjust, [name]: value };
    if (locked && name === "width") next.height = (adjust.height * value) / adjust.width;
    if (locked && name === "height") next.width = (adjust.width * value) / adjust.height;
    adjustState.set(setAdjust(adjustState.get(), clipId, screen, next));
  };

  return (
    <div role="group" aria-label="Regola a mano" className="flex w-full flex-col gap-2 border-t border-neutral-800 pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {walls.length > 1 && (
          <>
            <span className="text-xs text-neutral-400">Regola</span>
            {[COMMON, ...walls].map((name) => (
              <button
                key={name}
                aria-pressed={screen === name}
                onClick={() => setPicked(name)}
                className={`rounded-md border px-3 py-1.5 ${
                  screen === name ? "border-sky-500 bg-sky-900 text-white" : "border-neutral-700 text-neutral-400 hover:text-white"
                }`}
              >
                {name || "Tutti insieme"}
              </button>
            ))}
          </>
        )}
        <label className="flex items-center gap-2 text-neutral-300">
          <input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} className="size-4 accent-red-500" />
          Larghezza e altezza insieme
        </label>
        <button
          className="btn ml-auto py-1.5"
          onClick={() => adjustState.set(setAdjust(adjustState.get(), clipId, screen, NO_ADJUST))}
        >
          Azzera
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1">
        {FIELDS.map(([name, label]) => {
          const [min, max] = LIMITS[name];
          return (
            <div key={name} className="flex items-center gap-2">
              <span className="w-28 shrink-0">{label}</span>
              <input
                type="range"
                aria-label={label}
                min={min}
                max={max}
                step={0.5}
                value={adjust[name]}
                onChange={(e) => change(name, Number(e.target.value))}
                className="h-7 min-w-0 flex-1 accent-red-500"
              />
              <input
                key={adjust[name]}
                type="number"
                aria-label={`${label}, numero`}
                step={0.5}
                defaultValue={Math.round(adjust[name] * 10) / 10}
                onBlur={(e) => e.target.value !== "" && Number(e.target.value) !== Math.round(adjust[name] * 10) / 10 && change(name, Number(e.target.value))}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                className="field w-20 py-1 text-right tabular-nums"
              />
              <span className="text-neutral-400">%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

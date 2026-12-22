"use client";

import type { ScreenMap } from "@/core/map";
import { CANVAS, EACH, WHOLE, joinScreens, targetScreens } from "@/core/show";

/** Scelta della destinazione. `own`, se c'è, aggiunge la voce "ognuna la sua" (valore vuoto). */
export function TargetPicker({ map, label, target, own, onChange }: {
  map: ScreenMap;
  label: string;
  target: string;
  own?: string;
  onChange: (target: string) => void;
}) {
  const chosen = target ? targetScreens(map, target) : [];
  const toggle = (name: string) => {
    const names = map.screens.map((s) => s.name).filter((n) => (n === name ? !chosen.includes(n) : chosen.includes(n)));
    if (names.length) onChange(joinScreens(map, names));
  };

  return (
    <>
      <select
        aria-label={label}
        className="field w-auto min-w-0 flex-1"
        value={chosen.length ? EACH : target}
        onChange={(e) => onChange(e.target.value)}
      >
        {own && <option value="">{own}</option>}
        <option value={WHOLE}>Unica su tutti i ledwall</option>
        <option value={EACH}>Sui ledwall che scelgo</option>
        <option value={CANVAS}>Monitor intero, come GrandVJ</option>
      </select>
      {chosen.length > 0 && (
        <div role="group" aria-label={`${label}: ledwall accesi`} className="flex shrink-0 gap-1">
          {map.screens.map(({ name }) => {
            const on = chosen.includes(name);
            return (
              <button
                key={name}
                aria-pressed={on}
                disabled={on && chosen.length === 1}
                onClick={() => toggle(name)}
                className={`rounded-md border px-3 py-2 text-sm ${
                  on ? "border-sky-500 bg-sky-900 text-white" : "border-neutral-700 text-neutral-400 hover:text-white"
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

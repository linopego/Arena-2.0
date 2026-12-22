"use client";

import { INTERVALS } from "@/core/auto";
import { autoState, banksState } from "@/lib/shared-state";

export function AutoBank() {
  const auto = autoState.use();
  const { current, names } = banksState.use();
  const here = auto.on && auto.bank === current;

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2 pb-1.5 text-sm">
      {auto.on && !here && <span className="text-green-400">Automatico su {names[auto.bank]}</span>}
      <button
        className={`btn py-1.5 ${here ? "border-green-500 text-green-400" : ""}`}
        aria-pressed={here}
        onClick={() => autoState.set({ ...auto, on: !here, bank: current })}
      >
        {here ? "Automatico attivo" : "Automatico"}
      </button>
      <label className="flex items-center gap-2 text-neutral-400">
        ogni
        <select
          aria-label="Durata di ogni grafica"
          className="field w-auto py-1.5"
          value={auto.every}
          onChange={(e) => autoState.set({ ...auto, every: e.target.value })}
        >
          {INTERVALS.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import defaultMap from "../../config/mappa.json";
import { parseMap, type ScreenMap } from "@/core/map";
import { mapState, measureState, outputInfo } from "@/lib/shared-state";
import { Dialog } from "./dialog";

const FIELDS = [
  ["x", "X"],
  ["y", "Y"],
  ["width", "Largh."],
  ["height", "Alt."],
] as const;

export function MapDialog({ outputOpen, onClose }: { outputOpen: boolean; onClose: () => void }) {
  const measuring = measureState.use();
  const output = outputInfo.use();
  const [initial] = useState(() => mapState.get());
  const [draft, setDraftOnly] = useState<ScreenMap>(() => mapState.get());
  const [errors, setErrors] = useState<string[]>([]);

  // La griglia copre lo show: non deve restare accesa per sbaglio.
  useEffect(() => () => measureState.set(false), []);

  /** Ogni modifica valida va subito sui ledwall, così si aggiusta guardandoli. */
  const setDraft = (next: ScreenMap) => {
    setDraftOnly(next);
    const result = parseMap(next);
    setErrors(result.ok ? [] : result.errors);
    if (result.ok) mapState.set(result.map);
  };

  const setScreen = (index: number, patch: Partial<ScreenMap["screens"][number]>) =>
    setDraft({ ...draft, screens: draft.screens.map((s, i) => (i === index ? { ...s, ...patch } : s)) });

  return (
    <Dialog title="Mappa degli schermi" onClose={onClose}>
      <div className="mb-5 flex items-center gap-4 rounded-lg bg-neutral-950 p-4">
        <p className="mr-auto text-sm">
          {outputOpen ? (
            <>
              Monitor dei ledwall: {output.width}×{output.height}.{" "}
              {output.full ? "A schermo intero." : <b className="text-amber-300">Non è a schermo intero: le misure sarebbero sbagliate.</b>}
            </>
          ) : (
            "L'uscita è chiusa: premi prima Apri sui ledwall."
          )}
        </p>
        <button className="btn" disabled={!outputOpen} aria-pressed={measuring} onClick={() => measureState.set(!measuring)}>
          {measuring ? "Spegni la griglia" : "Griglia di misura"}
        </button>
      </div>
      <p className="text-sm text-neutral-400">
        In pixel dei ledwall, come li scrive la griglia. L&apos;uscita si adatta da sola al monitor. Le modifiche si vedono
        subito.
      </p>
      <div className="mt-4 flex gap-4">
        {(["width", "height"] as const).map((field) => (
          <label key={field} className="text-sm text-neutral-400">
            {field === "width" ? "Larghezza uscita" : "Altezza uscita"}
            <input
              type="number"
              className="field mt-1 text-neutral-100"
              value={draft[field] || ""}
              onChange={(e) => setDraft({ ...draft, [field]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>

      <table className="mt-5 w-full text-left">
        <thead className="text-sm text-neutral-400">
          <tr>
            <th className="font-normal">Schermo</th>
            {FIELDS.map(([, label]) => (
              <th key={label} className="font-normal">{label}</th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {draft.screens.map((s, i) => (
            <tr key={i}>
              <td className="py-1 pr-2">
                <input aria-label="Nome" className="field" value={s.name} onChange={(e) => setScreen(i, { name: e.target.value })} />
              </td>
              {FIELDS.map(([field, label]) => (
                <td key={field} className="w-24 py-1 pr-2">
                  <input
                    type="number"
                    aria-label={`${s.name} ${label}`}
                    className="field"
                    value={s[field]}
                    onChange={(e) => setScreen(i, { [field]: Number(e.target.value) })}
                  />
                </td>
              ))}
              <td>
                <button
                  className="px-2 py-1 text-sm text-neutral-400 hover:text-white"
                  onClick={() => setDraft({ ...draft, screens: draft.screens.filter((_, j) => j !== i) })}
                >
                  Togli
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {errors.length > 0 && (
        <ul role="alert" className="mt-4 list-disc pl-5 text-sm text-red-400">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          className="btn"
          onClick={() =>
            setDraft({ ...draft, screens: [...draft.screens, { name: "Nuovo", x: 0, y: 0, width: 256, height: 256 }] })
          }
        >
          Aggiungi schermo
        </button>
        <button className="btn mr-auto" onClick={() => setDraft(defaultMap)}>Valori iniziali</button>
        <button className="btn" disabled={draft === initial} onClick={() => setDraft(initial)}>Annulla modifiche</button>
      </div>
    </Dialog>
  );
}

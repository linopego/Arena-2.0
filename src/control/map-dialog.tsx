"use client";

import { useEffect, useRef, useState } from "react";
import defaultMap from "../../config/mappa.json";
import { parseMap, type ScreenMap } from "@/core/map";
import { mapState } from "@/lib/shared-state";

const FIELDS = [
  ["x", "X"],
  ["y", "Y"],
  ["width", "Largh."],
  ["height", "Alt."],
] as const;

const input = "w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1.5 tabular-nums";

export function MapDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<ScreenMap>(() => mapState.get());
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => dialog.current?.showModal(), []);

  const setScreen = (index: number, patch: Partial<ScreenMap["screens"][number]>) =>
    setDraft({ ...draft, screens: draft.screens.map((s, i) => (i === index ? { ...s, ...patch } : s)) });

  const save = () => {
    const result = parseMap(draft);
    if (!result.ok) return setErrors(result.errors);
    mapState.set(result.map);
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto w-full max-w-2xl rounded-xl border border-neutral-700 bg-neutral-900 p-6 text-neutral-100 backdrop:bg-black/70"
    >
      <h2 className="text-xl font-semibold">Mappa degli schermi</h2>
      <p className="mt-1 text-sm text-neutral-400">In pixel, dall&apos;angolo in alto a sinistra dell&apos;uscita.</p>

      <div className="mt-5 flex gap-4">
        {(["width", "height"] as const).map((field) => (
          <label key={field} className="text-sm text-neutral-400">
            {field === "width" ? "Larghezza uscita" : "Altezza uscita"}
            <input
              type="number"
              className={`${input} mt-1 text-neutral-100`}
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
                <input aria-label="Nome" className={input} value={s.name} onChange={(e) => setScreen(i, { name: e.target.value })} />
              </td>
              {FIELDS.map(([field, label]) => (
                <td key={field} className="w-24 py-1 pr-2">
                  <input
                    type="number"
                    aria-label={`${s.name} ${label}`}
                    className={input}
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
        <button className="btn" onClick={() => setDraft(defaultMap)}>Valori iniziali</button>
        <span className="flex-1" />
        <button className="btn" onClick={onClose}>Annulla</button>
        <button className="btn btn-primary" onClick={save}>Salva</button>
      </div>
    </dialog>
  );
}

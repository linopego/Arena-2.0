"use client";

import type { ScreenMap } from "@/core/map";
import { EACH, WHOLE } from "@/core/show";
import type { Clip } from "@/lib/clips";

const targetLabel = (target: string) =>
  target === WHOLE ? "Tutta l'uscita" : target === EACH ? "Ogni schermo" : target;

const field = "w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-sm";

export function ClipCard(props: {
  clip: Clip;
  map: ScreenMap;
  onAir: boolean;
  editing: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<Clip>) => void;
  onDelete: () => void;
}) {
  const { clip, map, onAir, editing, onToggle, onChange, onDelete } = props;

  return (
    <li
      className={`overflow-hidden rounded-xl border-2 bg-neutral-900 ${onAir ? "border-red-500" : "border-neutral-800"}`}
    >
      <button aria-pressed={onAir} onClick={onToggle} className="block w-full text-left hover:bg-neutral-800">
        <div className="relative flex h-28 items-center justify-center bg-black">
          {clip.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clip.thumb} alt="" className="h-full w-full object-contain" />
          ) : (
            <span className="text-sm text-neutral-500">Pagina HTML</span>
          )}
          {onAir && (
            <span className="absolute left-2 top-2 rounded bg-red-600 px-2 py-0.5 text-xs font-semibold">In onda</span>
          )}
        </div>
        <div className="px-3 py-2.5">
          <p className="truncate font-medium">{clip.name}</p>
          <p className="text-sm text-neutral-400">{targetLabel(clip.target)}</p>
        </div>
      </button>

      {editing && (
        <div className="flex flex-col gap-2 border-t border-neutral-800 p-3">
          <input
            aria-label="Nome"
            className={field}
            defaultValue={clip.name}
            onBlur={(e) => e.target.value.trim() && onChange({ name: e.target.value.trim() })}
          />
          <select aria-label="Dove va" className={field} value={clip.target} onChange={(e) => onChange({ target: e.target.value })}>
            {[WHOLE, EACH, ...map.screens.map((s) => s.name)].map((t) => (
              <option key={t} value={t}>{targetLabel(t)}</option>
            ))}
          </select>
          {clip.kind !== "html" && (
            <select
              aria-label="Come si adatta"
              className={field}
              value={clip.fit}
              onChange={(e) => onChange({ fit: e.target.value as Clip["fit"] })}
            >
              <option value="cover">Riempi (può tagliare i bordi)</option>
              <option value="contain">Mostra intero</option>
            </select>
          )}
          <button className="py-1 text-sm text-red-400 hover:text-red-300" onClick={onDelete}>Elimina</button>
        </div>
      )}
    </li>
  );
}

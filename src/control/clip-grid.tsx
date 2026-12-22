"use client";

import { useEffect, useState } from "react";
import { COLUMNS, freeSlot, slotCount, type Place } from "@/core/banks";
import type { ScreenMap } from "@/core/map";
import { isOnAir, placed, plays, type Show } from "@/core/show";
import type { Clip } from "@/lib/clips";
import { banksState, placementState } from "@/lib/shared-state";
import { padLabel } from "@/lib/use-midi";
import { AutoBank } from "./auto-bank";
import { PlayTime } from "./play-time";
import { TargetIcon } from "./target-icon";

const DRAG_TYPE = "application/x-regia-clip";

export function ClipGrid(props: {
  clips: Clip[];
  map: ScreenMap;
  show: Show;
  /** Prova in preparazione, se c'è. */
  cue: Show | null;
  selectedId: string | null;
  onToggle: (clip: Clip) => void;
  onSelect: (id: string) => void;
  onMove: (id: string, to: Place) => void;
  onFiles: (files: File[], slot: number) => void;
  onPick: (slot: number) => void;
}) {
  const { clips, map, show, cue, selectedId, onToggle, onSelect, onMove, onFiles, onPick } = props;
  const banks = banksState.use();
  const placement = placementState.use();
  const [renaming, setRenaming] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);

  // Ridisegna quando parte ciò che aspettava il battito.
  const [, redraw] = useState(0);
  useEffect(() => {
    const wait = show.at - Date.now();
    if (wait <= 0) return;
    const timer = setTimeout(() => redraw((n) => n + 1), wait + 20);
    return () => clearTimeout(timer);
  }, [show.at]);
  const waiting = new Set(plays(show).filter((p) => p.startedAt > Date.now()).map((p) => p.clipId));

  const bank = banks.current;
  const bySlot = new Map(clips.filter((c) => c.bank === bank).map((c) => [c.slot, c]));

  const rename = (index: number, name: string) => {
    setRenaming(null);
    if (name.trim()) banksState.set({ ...banks, names: banks.names.map((n, i) => (i === index ? name.trim() : n)) });
  };

  /** Riceve sia una grafica spostata sia file trascinati dal computer. */
  const dropZone = (key: string, onDrop: (e: React.DragEvent) => void) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(key);
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setOver(null);
      onDrop(e);
    },
  });

  return (
    <section aria-label="Grafiche" className="flex min-h-60 flex-1 flex-col">
      <div className="flex items-end gap-4">
      <div className="flex min-w-0 items-end gap-1 overflow-x-auto" role="tablist">
        {banks.names.map((name, i) =>
          renaming === i ? (
            <input
              key={i}
              autoFocus
              aria-label="Nome del bank"
              className="field w-36 rounded-b-none"
              defaultValue={name}
              onBlur={(e) => rename(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setRenaming(null);
              }}
            />
          ) : (
            <button
              key={i}
              role="tab"
              aria-selected={i === bank}
              title="Doppio clic per rinominare"
              onClick={() => banksState.set({ ...banks, current: i })}
              onDoubleClick={() => setRenaming(i)}
              {...dropZone(`bank-${i}`, (e) => {
                const id = e.dataTransfer.getData(DRAG_TYPE);
                if (id) onMove(id, { bank: i, slot: freeSlot(clips, i) });
              })}
              className={`flex items-center gap-2 whitespace-nowrap rounded-t-lg px-4 py-2 text-sm ${
                i === bank ? "bg-neutral-900 text-white" : "text-neutral-400 hover:text-white"
              } ${over === `bank-${i}` ? "bg-sky-900" : ""}`}
            >
              {name}
              {clips.some((c) => c.bank === i && isOnAir(show, c.id)) && (
                <span className="size-2 rounded-full bg-red-500" role="img" aria-label="in onda" />
              )}
            </button>
          ),
        )}
        <button
          className="px-3 py-2 text-sm text-neutral-400 hover:text-white"
          onClick={() =>
            banksState.set({ names: [...banks.names, `Bank ${banks.names.length + 1}`], current: banks.names.length })
          }
        >
          Nuovo bank
        </button>
      </div>
      <AutoBank />
      </div>

      <ul
        className="grid flex-1 content-start gap-2 overflow-y-auto rounded-b-xl rounded-tr-xl bg-neutral-900 p-3"
        style={{ gridTemplateColumns: `repeat(${COLUMNS}, minmax(6.5rem, 1fr))` }}
      >
        {Array.from({ length: slotCount(clips, bank) }, (_, slot) => {
          const clip = bySlot.get(slot);
          const zone = dropZone(`slot-${slot}`, (e) => {
            const id = e.dataTransfer.getData(DRAG_TYPE);
            if (id) onMove(id, { bank, slot });
            else onFiles([...e.dataTransfer.files], slot);
          });
          const target = over === `slot-${slot}` ? "outline-2 outline-sky-400" : "";

          if (!clip) {
            return (
              <li key={slot} {...zone} className={`rounded-lg ${target}`}>
                <button
                  aria-label={`Aggiungi file nel posto ${slot + 1}`}
                  onClick={() => onPick(slot)}
                  className="h-full min-h-22 w-full rounded-lg border border-neutral-800 text-transparent hover:border-neutral-600 hover:text-neutral-400 focus-visible:text-neutral-400"
                >
                  Aggiungi
                </button>
              </li>
            );
          }

          const onAir = isOnAir(show, clip.id);
          const cued = !!cue && isOnAir(cue, clip.id);
          const badge = waiting.has(clip.id) ? "In attesa" : cued && !onAir ? "In prova" : null;
          return (
            <li
              key={slot}
              {...zone}
              draggable
              onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, clip.id)}
              className={`relative rounded-lg border-2 ${
                cued ? `border-amber-500 ${onAir ? "bg-red-950" : "bg-neutral-800"}` : onAir ? "border-red-500 bg-red-950" : selectedId === clip.id ? "border-sky-500 bg-neutral-800" : "border-transparent bg-neutral-800"
              } ${target}`}
            >
              <button
                aria-pressed={onAir}
                title={clip.name}
                onClick={() => onToggle(clip)}
                className="block w-full overflow-hidden rounded-md text-left hover:brightness-125"
              >
                {clip.thumb ? (
                  <img src={clip.thumb} alt="" draggable={false} className="h-16 w-full bg-black object-contain" />
                ) : (
                  <span className="flex h-16 items-center justify-center bg-black text-xs text-neutral-400">HTML</span>
                )}
                <span className="flex items-center gap-1.5 px-2 py-1.5 text-neutral-400">
                  <span className="mr-auto truncate text-xs text-neutral-100">{clip.name}</span>
                  {clip.over && <span className="text-[10px]">Sopra</span>}
                  <TargetIcon map={map} target={placed(placement, clip)} />
                </span>
              </button>
              {clip.kind === "video" && <PlayTime id={clip.id} duration={clip.duration ?? 0} />}
              {clip.pad && (
                <span className="pointer-events-none absolute left-1 top-1 rounded bg-black/80 px-1.5 py-0.5 text-[11px] text-neutral-200">
                  {padLabel(clip.pad)}
                </span>
              )}
              {badge && (
                <span className={`pointer-events-none absolute left-1 top-10 rounded px-1.5 py-0.5 text-[11px] font-medium ${badge === "In attesa" ? "animate-pulse bg-red-600 text-white" : "bg-amber-500 text-black"}`}>
                  {badge}
                </span>
              )}
              <button
                aria-label={`Modifica ${clip.name}`}
                onClick={() => onSelect(clip.id)}
                className="absolute right-0 top-0 rounded-bl-lg bg-black/70 p-1.5 text-neutral-300 hover:text-white"
              >
                <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor" aria-hidden>
                  <path d="M11.5 1.5l3 3L5 14l-3.8.8L2 11z" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

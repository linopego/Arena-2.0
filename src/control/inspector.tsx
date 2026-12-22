"use client";

import { useState } from "react";
import type { ScreenMap } from "@/core/map";
import { CANVAS, targetScreens } from "@/core/show";
import type { Clip } from "@/lib/clips";
import { useSoundCheck } from "@/lib/audio-output";
import { COLORS, DEFAULT_COLORS } from "@/core/visuals";
import { adjustState, musicState } from "@/lib/shared-state";
import { padLabel } from "@/lib/use-midi";
import { AdjustPanel } from "./adjust-panel";
import { Lighten } from "./lighten";
import { Smoothness } from "./play-time";
import { TargetPicker } from "./target-picker";

const label = "flex min-w-0 flex-1 basis-32 flex-col gap-1 text-xs text-neutral-400";

export function Inspector(props: {
  clip: Clip | null;
  /** Dove va davvero, contando la posizione comune. */
  target: string;
  map: ScreenMap;
  learning: boolean;
  onLearn: () => void;
  onChange: (patch: Partial<Clip>) => void;
  onDelete: () => void;
  onLightened: (clip: Clip) => Promise<void>;
}) {
  const { clip, target, map, learning, onLearn, onChange, onDelete, onLightened } = props;
  const soundCheck = useSoundCheck(clip);
  const adjusts = adjustState.use();
  const music = musicState.use();
  const [adjusting, setAdjusting] = useState(false);
  if (!clip) {
    return (
      <section aria-label="Grafica selezionata" className="panel flex min-h-20 items-center px-4 text-sm text-neutral-400">
        Premi una grafica per mandarla in onda, la sua matita per cambiarne nome, posizione, livello e pad o tasto.
      </section>
    );
  }

  const walls = targetScreens(map, target);

  return (
    <section aria-label="Grafica selezionata" className="panel flex min-h-20 flex-wrap items-end gap-3 p-3">
      <label className={label}>
        <span className="truncate">
          Nome{clip.width > 0 && ` (${clip.width}×${clip.height}${clip.duration ? `, ${clip.duration.toLocaleString("it-IT", { maximumFractionDigits: 1 })} s` : ""})`}
        </span>
        <input
          key={clip.id}
          className="field"
          defaultValue={clip.name}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== clip.name) onChange({ name });
          }}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
      </label>
      <div className="flex flex-[2] basis-72 flex-col gap-1 text-xs text-neutral-400">
        Dove va
        <div className="flex gap-1">
          <TargetPicker map={map} label="Dove va" target={target} onChange={(next) => onChange({ target: next })} />
        </div>
      </div>
      <label className={label}>
        Livello
        <select className="field" value={clip.over ? "over" : "main"} onChange={(e) => onChange({ over: e.target.value === "over" })}>
          <option value="main">Sfondo</option>
          <option value="over">Sopra (logo)</option>
        </select>
      </label>
      {walls.length > 1 && (
        <label className={label}>
          Su più ledwall
          <select className="field" value={clip.spread ? "one" : "each"} onChange={(e) => onChange({ spread: e.target.value === "one" })}>
            <option value="each">Ripetuto su ognuno</option>
            <option value="one">Uno solo, steso su tutti</option>
          </select>
        </label>
      )}
      {target !== CANVAS && (
        <label className={label}>
          Adattamento
          <select
            className="field"
            value={clip.kind === "html" && clip.fit === "contain" ? "cover" : clip.fit}
            onChange={(e) => onChange({ fit: e.target.value as Clip["fit"] })}
          >
            <option value="cover">{clip.kind === "html" ? "Normale" : "Riempi, taglia i bordi"}</option>
            <option value="fill">Stira, senza tagli</option>
            {clip.kind !== "html" && <option value="contain">Mostra intero</option>}
          </select>
        </label>
      )}
      {clip.visual && (
        <label className={label}>
          Colori
          <select className="field" value={clip.colors ?? DEFAULT_COLORS} onChange={(e) => onChange({ colors: e.target.value })}>
            {Object.entries(COLORS).map(([id, { name }]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </label>
      )}
      {music.on && !clip.visual && (
        <label className={label}>
          Con la musica
          <select
            className="field"
            value={clip.follow === undefined ? "auto" : clip.follow ? "yes" : "no"}
            onChange={(e) => onChange({ follow: { yes: true, no: false }[e.target.value] })}
          >
            <option value="auto">Automatico</option>
            <option value="yes">Segue il ritmo</option>
            <option value="no">Resta com&apos;è</option>
          </select>
        </label>
      )}
      {clip.kind !== "image" && !clip.visual && (
        <label className={label}>
          Audio
          <select className="field" value={clip.sound === false ? "off" : "on"} onChange={(e) => onChange({ sound: e.target.value === "on" })}>
            <option value="on">Attivo</option>
            <option value="off">Muto</option>
          </select>
        </label>
      )}
      {clip.kind === "video" && (
        <label className={label}>
          Velocità
          <select className="field" value={clip.beats} onChange={(e) => onChange({ beats: Number(e.target.value) })}>
            <option value={0}>Originale</option>
            {[4, 8, 16, 32, 64].map((n) => (
              <option key={n} value={n}>A tempo, {n} battiti</option>
            ))}
          </select>
        </label>
      )}
      <button
        className={`btn ${adjusting ? "border-sky-500" : ""}`}
        aria-expanded={adjusting}
        onClick={() => setAdjusting(!adjusting)}
      >
        {adjusts[clip.id] ? "Regola a mano (regolata)" : "Regola a mano"}
      </button>
      <div className="flex items-center gap-2">
        <button className="btn" onClick={onLearn}>
          {learning ? "Premi un pad o un tasto" : clip.pad ? padLabel(clip.pad) : "Assegna pad o tasto"}
        </button>
        {clip.pad && !learning && (
          <button className="px-1 text-sm text-neutral-400 hover:text-white" onClick={() => onChange({ pad: null })}>
            Togli
          </button>
        )}
        <button className="px-2 py-2.5 text-sm text-red-400 hover:text-red-300" onClick={onDelete}>Elimina</button>
      </div>
      {adjusting && <AdjustPanel key={clip.id} clipId={clip.id} walls={clip.spread && walls.length > 1 ? [] : walls} />}
      {clip.kind === "video" && <Smoothness id={clip.id} />}
      {clip.kind === "video" && <Lighten clip={clip} onSaved={onLightened} />}
      {soundCheck === "no" && clip.sound && (
        <p className="w-full text-xs text-amber-200">
          In questo file Chrome non trova audio. Se dovrebbe averlo, esportalo di nuovo in MP4 con audio AAC.
        </p>
      )}
      {clip.over && (
        <p className="w-full text-xs text-neutral-400">
          Sta sopra il loop se ha il fondo trasparente: PNG, SVG o pagina HTML senza sfondo. Un MP4 o un JPG lo copre.
        </p>
      )}
    </section>
  );
}

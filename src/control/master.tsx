"use client";

import { useEffect, useRef } from "react";
import { TEST_PATTERN, isOnAir } from "@/core/show";
import { clampBpm, type Tempo } from "@/core/tempo";
import { clearAll } from "@/lib/actions";
import { musicState, showState, tempoState } from "@/lib/shared-state";
import type { useAudioTempo } from "@/lib/use-audio-tempo";

/** Lampeggia sul battito, per controllare a occhio che il tempo sia giusto. */
function BeatLight({ tempo }: { tempo: Tempo }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const duration = 60_000 / tempo.bpm;
    const animation = ref.current!.animate([{ opacity: 1 }, { opacity: 0.15 }], { duration, iterations: Infinity });
    animation.currentTime = (((Date.now() - tempo.beatAt) % duration) + duration) % duration;
    return () => animation.cancel();
  }, [tempo]);
  return <span ref={ref} className="size-3 shrink-0 rounded-full bg-red-500" aria-hidden />;
}

export function Master({ audio, onTap, onTest }: {
  audio: ReturnType<typeof useAudioTempo>;
  onTap: () => void;
  onTest: () => void;
}) {
  const show = showState.use();
  const tempo = tempoState.use();
  const music = musicState.use();
  const testing = isOnAir(show, TEST_PATTERN);

  return (
    <section aria-label="Comandi generali" className="panel flex w-80 shrink-0 flex-col gap-3 p-4">
      <button
        aria-pressed={show.blackout}
        onClick={() => showState.set({ ...show, blackout: !show.blackout })}
        className={`rounded-lg border py-3.5 text-lg font-semibold ${
          show.blackout ? "border-red-600 bg-red-600" : "border-neutral-600 hover:bg-neutral-800"
        }`}
      >
        {show.blackout ? "Blackout attivo" : "Blackout"}
      </button>

      <label className="flex items-center gap-3 text-sm">
        Luminosità
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(show.dimmer * 100)}
          onChange={(e) => showState.set({ ...show, dimmer: Number(e.target.value) / 100 })}
          className="h-7 min-w-0 flex-1 accent-red-500"
        />
        <span className="w-10 text-right tabular-nums">{Math.round(show.dimmer * 100)}%</span>
      </label>

      <label className="flex items-center gap-3 text-sm">
        Volume
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(show.volume * 100)}
          onChange={(e) => showState.set({ ...show, volume: Number(e.target.value) / 100 })}
          className="h-7 min-w-0 flex-1 accent-red-500"
        />
        <span className="w-10 text-right tabular-nums">{Math.round(show.volume * 100)}%</span>
      </label>

      <div className="flex items-stretch gap-3">
        <label className="flex flex-1 items-center gap-2 rounded-lg bg-black px-3">
          <BeatLight tempo={tempo} />
          <input
            key={tempo.bpm}
            aria-label="BPM"
            type="number"
            step="0.1"
            defaultValue={tempo.bpm}
            onBlur={(e) => {
              const bpm = Number(e.target.value);
              if (bpm > 0 && bpm !== tempo.bpm) tempoState.set({ ...tempo, bpm: clampBpm(bpm) });
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="w-full min-w-0 bg-transparent text-2xl font-semibold tabular-nums outline-none"
          />
          <span className="text-sm text-neutral-400">BPM</span>
        </label>
        <button className="btn px-6 font-semibold active:bg-neutral-700" onPointerDown={onTap} onKeyDown={(e) => e.key === "Enter" && !e.repeat && onTap()}>
          Tap
        </button>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <button className="btn py-2" aria-pressed={audio.listening} onClick={() => (audio.listening ? audio.stop() : audio.start())}>
          {audio.listening ? "Smetti di ascoltare" : "Ascolta la musica"}
        </button>
        {audio.listening && (
          <span role="status" className={audio.silent ? "text-amber-200" : audio.hearing && !audio.manual ? "text-green-400" : "text-neutral-400"}>
            {audio.silent ? "Non arriva audio" : audio.manual ? "BPM a mano" : audio.hearing ? "Ritmo trovato" : "Cerco il ritmo"}
          </span>
        )}
      </div>
      {audio.listening && audio.manual && (
        <button className="btn py-2 text-sm" onClick={() => audio.setManual(false)}>Torna ai BPM automatici</button>
      )}
      {audio.listening && audio.inputs.length > 1 && (
        <select aria-label="Ingresso audio" className="field" value={audio.inputId} onChange={(e) => audio.start(e.target.value)}>
          {audio.inputs.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>{d.label}</option>
          ))}
        </select>
      )}
      <div className="flex items-center gap-3 text-sm">
        <button
          className={`btn shrink-0 py-2 ${music.on ? "border-green-500 text-green-400" : ""}`}
          aria-pressed={music.on}
          title="I loop si adattano ai BPM e pulsano sui bassi"
          onClick={() => {
            musicState.set({ ...music, on: !music.on });
            if (!music.on && !audio.listening) audio.start();
          }}
        >
          {music.on ? "Loop a ritmo attivo" : "Loop a ritmo"}
        </button>
        <input
          type="range"
          aria-label="Quanto reagiscono alla musica"
          title="Quanto reagiscono loop e visual"
          min={0}
          max={100}
          value={Math.round(music.amount * 100)}
          onChange={(e) => musicState.set({ ...music, amount: Number(e.target.value) / 100 })}
          className="h-7 min-w-0 flex-1 accent-red-500"
        />
      </div>
      {audio.error && <p role="alert" className="text-sm text-red-300">{audio.error}</p>}

      <label className="flex items-center gap-3 text-sm">
        Dissolvenza
        <select className="field flex-1" value={show.fadeMs} onChange={(e) => showState.set({ ...show, fadeMs: Number(e.target.value) })}>
          <option value={0}>Stacco netto</option>
          <option value={500}>0,5 secondi</option>
          <option value={1000}>1 secondo</option>
          <option value={2000}>2 secondi</option>
          <option value={4000}>4 secondi</option>
        </select>
      </label>

      <label className="flex items-center gap-3 text-sm">
        Lancio
        <select className="field flex-1" value={show.quantize} onChange={(e) => showState.set({ ...show, quantize: Number(e.target.value) })}>
          <option value={0}>Subito</option>
          <option value={1}>Sul prossimo battito</option>
          <option value={4}>Sulla prossima battuta (4 battiti)</option>
        </select>
      </label>

      <div className="mt-auto flex gap-2 text-sm">
        <button className="btn flex-1" onClick={clearAll}>Togli tutto</button>
        <button className={`btn flex-1 ${testing ? "border-red-500" : ""}`} aria-pressed={testing} onClick={onTest}>
          Pattern di test
        </button>
      </div>
    </section>
  );
}

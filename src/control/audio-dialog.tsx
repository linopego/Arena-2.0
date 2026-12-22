"use client";

import { useEffect, useState } from "react";
import { listAudioOutputs, playTestTone, useSoundCheck, type AudioOutput } from "@/lib/audio-output";
import type { Clip } from "@/lib/clips";
import { outputInfo, sinkState } from "@/lib/shared-state";
import { Dialog } from "./dialog";

function OnAir({ clip }: { clip: Clip }) {
  const check = useSoundCheck(clip);
  const text = !clip.sound
    ? "messa su Muto con la matita"
    : clip.kind === "html"
      ? "pagina HTML: suona sull'uscita predefinita di Windows, non su quella scelta qui"
      : { yes: "ha l'audio", no: "in questo file Chrome non trova audio", checking: "controllo…" }[check];
  return (
    <li className={clip.sound && check === "no" ? "text-red-300" : ""}>
      {clip.name}: {text}
    </li>
  );
}

export function AudioDialog({ onAir, outputOpen, onClose }: { onAir: Clip[]; outputOpen: boolean; onClose: () => void }) {
  const sink = sinkState.use();
  const { sinkFailed } = outputInfo.use();
  const [outputs, setOutputs] = useState<AudioOutput[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async (ask: boolean) => {
    setError(null);
    try {
      setOutputs(await listAudioOutputs(ask));
    } catch {
      setError("Per mostrare le uscite Chrome chiede il permesso del microfono: consentilo a ogni visita. Non viene registrato nulla.");
    }
  };
  useEffect(() => {
    load(false);
    const refresh = () => load(false);
    navigator.mediaDevices.addEventListener("devicechange", refresh);
    return () => navigator.mediaDevices.removeEventListener("devicechange", refresh);
  }, []);

  const options = sink.id && !outputs.some((o) => o.id === sink.id) ? [...outputs, { id: sink.id, label: `${sink.label} (non collegata)` }] : outputs;
  const sounding = onAir.filter((c) => c.kind !== "image");

  return (
    <Dialog title="Audio" onClose={onClose}>
      <label className="flex flex-col gap-1 text-sm">
        Dove esce il suono
        <select
          className="field text-base"
          value={sink.id}
          onChange={(e) => sinkState.set({ id: e.target.value, label: options.find((o) => o.id === e.target.value)?.label ?? "" })}
        >
          <option value="">Predefinita di Windows</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
      <div className="mt-4 flex gap-3">
        {outputs.length === 0 && <button className="btn btn-primary" onClick={() => load(true)}>Mostra le uscite del PC</button>}
        <button
          className="btn"
          onClick={() => {
            setError(null);
            playTestTone().catch(() => setError("Questa uscita non risponde: scegline un'altra o chiudi GrandVJ, che può tenerla occupata."));
          }}
        >
          Suono di prova
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
      {outputOpen && sinkFailed && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          La finestra dei ledwall non riesce a usare questa uscita: chiudi GrandVJ, poi chiudi e riapri la finestra dei ledwall.
        </p>
      )}

      <p className="mt-5 text-sm text-neutral-400">
        Se non senti le tre note del suono di prova, cambia uscita: di solito è la stessa scelta nelle preferenze audio di GrandVJ.
      </p>
      <h3 className="mt-5 text-sm font-semibold">In onda adesso</h3>
      <ul className="mt-1 space-y-1 text-sm text-neutral-300">
        {sounding.length ? sounding.map((c) => <OnAir key={c.id} clip={c} />) : <li>Nessun video o pagina HTML.</li>}
      </ul>
    </Dialog>
  );
}

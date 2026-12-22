import { useCallback, useEffect, useRef, useState } from "react";
import { estimateTempo, onsets } from "@/core/beat-detector";
import { clampBpm, keepBar } from "@/core/tempo";
import { tempoState } from "./shared-state";

const HOP = 512;
const SECONDS = 8;
const MIN_CONFIDENCE = 0.2;

// Misura l'energia ogni 512 campioni, fuori dal thread della pagina.
const WORKLET = `registerProcessor("energy", class extends AudioWorkletProcessor {
  sum = 0; count = 0;
  process([input]) {
    for (const v of input[0] ?? []) {
      this.sum += v * v;
      if (++this.count === ${HOP}) { this.port.postMessage([this.sum / ${HOP}, currentTime]); this.sum = this.count = 0; }
    }
    return true;
  }
});`;

/** Ricava i BPM dall'ingresso audio e li scrive nel tempo dello show. */
export function useAudioTempo() {
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [inputId, setInputId] = useState("");
  const stopRef = useRef<() => void>(() => {});

  const stop = useCallback(() => {
    stopRef.current();
    stopRef.current = () => {};
    setListening(false);
    setHearing(false);
  }, []);

  const start = useCallback(
    async (deviceId = "") => {
      stop();
      setError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            // I filtri per la voce rovinerebbero la musica.
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            ...(deviceId && { deviceId: { exact: deviceId } }),
          },
        });
        const context = new AudioContext();
        const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
        await context.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        await context.resume();

        const lowpass = new BiquadFilterNode(context, { type: "lowpass", frequency: 150 });
        const meter = new AudioWorkletNode(context, "energy", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
        context.createMediaStreamSource(stream).connect(lowpass).connect(meter);

        const hop = HOP / context.sampleRate;
        const energy: number[] = [];
        let endTime = 0;
        let previous = 0;
        meter.port.onmessage = ({ data }: MessageEvent<[number, number]>) => {
          energy.push(data[0]);
          endTime = data[1];
          if (energy.length > SECONDS / hop) energy.shift();
        };

        const timer = setInterval(() => {
          const found = estimateTempo(onsets(energy), hop);
          const sure = !!found && found.confidence >= MIN_CONFIDENCE;
          setHearing(sure);
          if (!sure) return;
          // Aggiorna solo quando due misure di fila concordano.
          const agrees = Math.abs(found.bpm - previous) / found.bpm < 0.02;
          previous = found.bpm;
          if (!agrees) return;
          const tempo = tempoState.get();
          const old = tempo.bpm;
          const close = Math.abs(old - found.bpm) / found.bpm < 0.015;
          const age = context.currentTime - endTime;
          const now = Date.now();
          const next = {
            bpm: clampBpm(close ? old * 0.7 + found.bpm * 0.3 : found.bpm),
            beatAt: now - (found.sinceBeat + age) * 1000,
          };
          tempoState.set(keepBar(tempo, next, now));
        }, 1000);

        stopRef.current = () => {
          clearInterval(timer);
          stream.getTracks().forEach((t) => t.stop());
          context.close();
        };
        stream.getAudioTracks()[0].onended = () => {
          stop();
          setError("L'ingresso audio si è scollegato.");
        };
        setInputs((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput"));
        setInputId(stream.getAudioTracks()[0].getSettings().deviceId ?? deviceId);
        setListening(true);
      } catch {
        setError("Chrome non può usare l'ingresso audio: controlla il permesso del microfono.");
      }
    },
    [stop],
  );

  useEffect(() => stop, [stop]);
  return { listening, hearing, error, inputs, inputId, start, stop };
}

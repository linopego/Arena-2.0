import { useCallback, useEffect, useRef, useState } from "react";
import { estimateTempo, onsets } from "@/core/beat-detector";
import { createFollower } from "@/core/music";
import { clampBpm, keepBar } from "@/core/tempo";
import { sendLevels } from "./music";
import { tempoState } from "./shared-state";

const HOP = 512;
const SECONDS = 8;
const MIN_CONFIDENCE = 0.2;
const QUIET = 0.0005; // volume sotto cui l'ingresso è di fatto muto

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
  const [silent, setSilent] = useState(false);
  /** BPM battuti a mano: l'ascolto continua a muovere i visual ma non li tocca. */
  const [manual, setManual] = useState(false);
  const manualRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [inputId, setInputId] = useState("");
  const stopRef = useRef<() => void>(() => {});

  const stop = useCallback(() => {
    stopRef.current();
    stopRef.current = () => {};
    setListening(false);
    setHearing(false);
    setSilent(false);
  }, []);

  const setManualBpm = useCallback((value: boolean) => {
    manualRef.current = value;
    setManual(value);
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

        const source = context.createMediaStreamSource(stream);
        const listen = (type: BiquadFilterType, frequency: number, Q?: number) => {
          const meter = new AudioWorkletNode(context, "energy", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
          source.connect(new BiquadFilterNode(context, { type, frequency, ...(Q && { Q }) })).connect(meter);
          return meter;
        };
        const meter = listen("lowpass", 150);
        const volumes = { bass: 0, mid: 0, high: 0 };
        listen("bandpass", 900, 0.6).port.onmessage = ({ data }) => (volumes.mid = Math.sqrt(data[0]));
        listen("highpass", 4000).port.onmessage = ({ data }) => (volumes.high = Math.sqrt(data[0]));
        const levels = createFollower();
        let loudest = 0;
        let odd = false;

        const hop = HOP / context.sampleRate;
        const energy: number[] = [];
        let endTime = 0;
        let previous = 0;
        meter.port.onmessage = ({ data }: MessageEvent<[number, number]>) => {
          energy.push(data[0]);
          endTime = data[1];
          if (energy.length > SECONDS / hop) energy.shift();
          volumes.bass = Math.sqrt(data[0]);
          loudest = Math.max(loudest * 0.997, volumes.bass, volumes.mid, volumes.high);
          const now = levels(volumes, hop);
          // Una misura ogni due: ai visual bastano una cinquantina di aggiornamenti al secondo.
          if ((odd = !odd)) sendLevels(now);
        };

        const timer = setInterval(() => {
          setSilent(energy.length > 2 / hop && loudest < QUIET);
          const found = estimateTempo(onsets(energy), hop);
          const sure = !!found && found.confidence >= MIN_CONFIDENCE;
          setHearing(sure);
          if (!sure || manualRef.current) return;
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
  return { listening, hearing, silent, manual, setManual: setManualBpm, error, inputs, inputId, start, stop };
}

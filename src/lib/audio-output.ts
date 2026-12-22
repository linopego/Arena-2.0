import { useEffect, useState } from "react";
import type { Clip } from "./clips";
import { sinkState } from "./shared-state";

export type AudioOutput = { id: string; label: string };

/** Chrome rivela i nomi delle uscite solo a chi ha il permesso del microfono: lo si chiede e lo si rilascia subito. */
export async function listAudioOutputs(ask: boolean): Promise<AudioOutput[]> {
  const list = async () =>
    (await navigator.mediaDevices.enumerateDevices())
      .filter((d) => d.kind === "audiooutput" && d.label && d.deviceId !== "default" && d.deviceId !== "communications")
      .map((d) => ({ id: d.deviceId, label: d.label }));
  const known = await list();
  if (known.length || !ask) return known;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const found = await list();
  stream.getTracks().forEach((t) => t.stop());
  return found;
}

/** Manda un video o un suono sull'uscita scelta. Fallisce se non è collegata. */
export async function applyAudioOutput(media: HTMLMediaElement) {
  const { id, label } = sinkState.get();
  if (!id) return media.setSinkId("");
  // Chrome può dare alla stessa uscita un codice diverso in ogni finestra: il nome invece resta.
  const outputs = await listAudioOutputs(false);
  const found = outputs.find((o) => o.id === id) ?? outputs.find((o) => o.label === label);
  return media.setSinkId(found?.id ?? id);
}

/** Tre note brevi, senza bisogno di un file: così funziona anche senza rete. */
function testTone(): Blob {
  const rate = 44100;
  const samples = new Int16Array(rate * 1.5);
  for (let i = 0; i < samples.length; i++) {
    const note = Math.floor(i / (rate / 2));
    const t = (i % (rate / 2)) / rate;
    samples[i] = 12000 * Math.sin(2 * Math.PI * [440, 554, 659][note] * t) * Math.min(1, t * 100) * Math.exp(-t * 4);
  }
  const header = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => [...s].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  header.setUint32(4, 36 + samples.byteLength, true);
  text(8, "WAVEfmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, rate, true);
  header.setUint32(28, rate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  text(36, "data");
  header.setUint32(40, samples.byteLength, true);
  return new Blob([header.buffer, samples], { type: "audio/wav" });
}

export async function playTestTone() {
  const url = URL.createObjectURL(testTone());
  const audio = new Audio(url);
  audio.addEventListener("ended", () => URL.revokeObjectURL(url));
  await applyAudioOutput(audio);
  await audio.play();
}

export type SoundCheck = "checking" | "yes" | "no";

/** Riproduce un attimo il video, muto, e guarda se Chrome ne ricava dell'audio. */
export function useSoundCheck(clip: Clip | null): SoundCheck {
  const [result, setResult] = useState<SoundCheck>("checking");
  const id = clip?.kind === "video" ? clip.id : null;

  useEffect(() => {
    setResult("checking");
    if (!id || !clip) return;
    const url = URL.createObjectURL(clip.blob);
    const video = document.createElement("video") as HTMLVideoElement & { webkitAudioDecodedByteCount?: number };
    video.muted = video.loop = true;
    video.src = url;
    video.play().catch(() => {});
    const started = Date.now();
    const timer = setInterval(() => {
      // Dove Chrome non espone il conteggio non si può dire: meglio tacere.
      if (video.webkitAudioDecodedByteCount !== 0) setResult(video.webkitAudioDecodedByteCount ? "yes" : "checking");
      else if (video.readyState >= 3 && Date.now() - started > 1500) setResult("no");
      else return;
      clearInterval(timer);
      video.pause();
    }, 100);
    return () => {
      clearInterval(timer);
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    };
    // Il contenuto di un file non cambia mai: conta solo quale file è.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return result;
}

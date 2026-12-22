import { useSyncExternalStore } from "react";
import { readMovie, writeMovie, type Encoded, type Read } from "@/core/mp4";
import { getClip, preview, saveClip, type Clip } from "./clips";

/** Lato lungo e lato corto massimi: più di così i ledwall non lo mostrano. */
const LONG = 1920;
const SHORT = 1080;
const BITRATE = 12_000_000;
const QUEUE = 6;
const WINDOW = 8 * 1024 * 1024;

export type Job = { clipId: string; name: string; progress: number; error?: string; done?: boolean };

let job: Job | null = null;
let abort: AbortController | null = null;
const listeners = new Set<() => void>();
const set = (next: Job | null) => {
  job = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useLighten = () => useSyncExternalStore(subscribe, () => job, () => null);
export const cancelLighten = () => abort?.abort();

export const isHeavy = (clip: Clip) => Math.max(clip.width, clip.height) > LONG || Math.min(clip.width, clip.height) > SHORT;

/** Legge il file a pezzi grandi: i 4K non stanno comodi tutti in memoria. */
function reader(blob: Blob): Read {
  let start = 0;
  let cached = new Uint8Array();
  return async (offset, size) => {
    if (offset < start || offset + size > start + cached.length) {
      cached = new Uint8Array(await blob.slice(offset, offset + Math.max(size, WINDOW)).arrayBuffer());
      start = offset;
      if (cached.length < size) throw new Error("file incompleto");
    }
    return cached.subarray(offset - start, offset - start + size);
  };
}

async function encoderConfig(width: number, height: number, framerate: number): Promise<VideoEncoderConfig> {
  for (const hardwareAcceleration of ["prefer-hardware", "no-preference"] as const) {
    const config: VideoEncoderConfig = { codec: "avc1.640028", width, height, framerate, bitrate: BITRATE, hardwareAcceleration, avc: { format: "avc" } };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
  }
  throw new Error("Chrome non sa creare H.264 su questo PC");
}

/** Rifà il video a misura di ledwall e copia l'audio com'è. */
export async function lighten(blob: Blob, onProgress: (value: number) => void, signal: AbortSignal): Promise<Blob> {
  if (!("VideoDecoder" in window)) throw new Error("serve Chrome aggiornato");
  const read = reader(blob);
  const movie = await readMovie(blob.size, read);
  const { samples, codec, description } = movie.video;
  const config: VideoDecoderConfig = { codec, description };
  if (!(await VideoDecoder.isConfigSupported(config).catch(() => null))?.supported) throw new Error("formato non gestito");

  const fps = samples.length / movie.duration;
  // 50 → 25, 60 → 30: un fotogramma sì e uno no, così il movimento resta regolare.
  const step = Math.max(1, Math.round(fps / 30 + 0.1));
  const frameTime = step / fps;
  // I fotogrammi escono in ordine di visione; quelli prima dell'inizio del filmato non si vedono.
  const skipped = samples.filter((s) => s.time < -0.5 / fps).length;

  const frames: Encoded[] = [];
  const canvas = new OffscreenCanvas(2, 2);
  const context = canvas.getContext("2d", { alpha: false })!;
  let avcC: Uint8Array | null = null;
  let failure: unknown = null;
  let shown = -skipped;
  let encoded = 0;
  let origin = 0;
  let wake = () => {};
  const fail = (error: unknown) => {
    failure ??= error;
    wake();
  };

  const encoder = new VideoEncoder({
    output(chunk, meta) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({ data, key: chunk.type === "key", time: chunk.timestamp / 1e6 });
      const d = meta?.decoderConfig?.description;
      if (d && !avcC) avcC = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice() : new Uint8Array(d).slice();
    },
    error: fail,
  });
  const setup = { ready: false };
  const waiting: VideoFrame[] = [];
  const encode = (frame: VideoFrame) => {
    context.drawImage(frame, 0, 0, canvas.width, canvas.height);
    if (encoded === 0) origin = frame.timestamp;
    const small = new VideoFrame(canvas, { timestamp: frame.timestamp - origin, duration: Math.round(frameTime * 1e6) });
    frame.close();
    // Un fotogramma completo al secondo: i salti e le riprese sono immediati.
    encoder.encode(small, { keyFrame: encoded % Math.max(1, Math.round(1 / frameTime)) === 0 });
    small.close();
    encoded++;
  };
  const begin = async (frame: VideoFrame) => {
    const { displayWidth: w, displayHeight: h } = frame;
    const scale = Math.min(1, LONG / Math.max(w, h), SHORT / Math.min(w, h));
    canvas.width = Math.max(2, Math.round((w * scale) / 2) * 2);
    canvas.height = Math.max(2, Math.round((h * scale) / 2) * 2);
    encoder.configure(await encoderConfig(canvas.width, canvas.height, 1 / frameTime));
    setup.ready = true;
    waiting.splice(0).forEach(encode);
  };
  let starting: Promise<void> | null = null;
  const decoder = new VideoDecoder({
    output(frame) {
      const wanted = shown >= 0 && shown % step === 0;
      shown++;
      if (!wanted || failure) return frame.close();
      try {
        if (setup.ready) return encode(frame);
        waiting.push(frame);
        starting ??= begin(frame).catch(fail);
      } catch (error) {
        fail(error);
      }
    },
    error: fail,
  });

  const check = () => {
    signal.throwIfAborted();
    if (failure) throw failure;
  };
  const wakeUp = () => wake();
  decoder.addEventListener("dequeue", wakeUp);
  encoder.addEventListener("dequeue", wakeUp);
  signal.addEventListener("abort", wakeUp);

  try {
    decoder.configure(config);
    for (const [i, s] of samples.entries()) {
      while (decoder.decodeQueueSize > QUEUE || encoder.encodeQueueSize > QUEUE) {
        check();
        await new Promise<void>((resolve) => (wake = resolve));
      }
      check();
      const data = await read(s.offset, s.size);
      decoder.decode(new EncodedVideoChunk({ type: s.key ? "key" : "delta", timestamp: Math.round(s.time * 1e6), data }));
      if (i % 10 === 0) onProgress(i / samples.length);
    }
    await decoder.flush();
    await starting;
    check();
    await encoder.flush();
    check();
    if (!avcC || frames.length === 0) throw new Error("nessun fotogramma");
    const audio: Uint8Array[] = [];
    for (const c of movie.audio?.chunks ?? []) audio.push((await read(c.offset, c.size)).slice());
    const parts = writeMovie(movie, { width: canvas.width, height: canvas.height, description: avcC, frameTime, frames }, audio);
    return new Blob(parts as BlobPart[], { type: "video/mp4" });
  } finally {
    waiting.forEach((f) => f.close());
    if (decoder.state !== "closed") decoder.close();
    if (encoder.state !== "closed") encoder.close();
  }
}

/** Alleggerisce un file già caricato e lo sostituisce, solo se quello nuovo si apre e dura uguale. */
export async function lightenClip(clip: Clip, onSaved: (clip: Clip) => Promise<void> | void) {
  if (job && !job.done && !job.error) return;
  abort = new AbortController();
  const { signal } = abort;
  const base = { clipId: clip.id, name: clip.name };
  set({ ...base, progress: 0 });
  let percent = 0;
  try {
    const blob = await lighten(
      clip.blob,
      (value) => {
        const next = Math.floor(value * 100);
        if (next !== percent) set({ ...base, progress: (percent = next) });
      },
      signal,
    );
    const { width, height, duration = 0 } = await preview("video", blob);
    if (clip.duration && Math.abs(duration - clip.duration) > 0.5) throw new Error("durata diversa dall'originale");
    signal.throwIfAborted();
    const latest = await getClip(clip.id); // riletta: nel frattempo può essere cambiata o eliminata
    if (!latest) return set(null);
    const updated = { ...latest, blob, width, height, duration };
    await saveClip(updated);
    await onSaved(updated);
    set({ ...base, progress: 100, done: true });
  } catch (error) {
    if (signal.aborted) return set(null);
    console.warn("Video non alleggerito", error);
    set({ ...base, progress: 0, error: (error as Error).message || "errore" });
  }
}

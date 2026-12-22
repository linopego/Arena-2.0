import { freeSlot, type Place } from "@/core/banks";
import { EACH, WHOLE } from "@/core/show";

export type ClipKind = "video" | "image" | "html";

export type Clip = {
  id: string;
  name: string;
  kind: ClipKind;
  blob: Blob;
  thumb: string | null;
  /** Dimensioni originali; 0 per le pagine HTML, che si adattano da sole. */
  width: number;
  height: number;
  target: string;
  fit: "cover" | "contain";
  /** Battiti che il loop deve durare; 0 = velocità originale. */
  beats: number;
  /** Pad MIDI che lo lancia quando il suo bank è aperto. */
  pad: string | null;
  bank: number;
  slot: number;
  addedAt: number;
};

let database: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("regia-gelsi", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("clips", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      database = null;
      reject(request.error);
    };
  });
  return database;
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction("clips", mode);
  const request = action(tx.objectStore("clips"));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? request.error);
  });
}

export const getClip = (id: string) => run<Clip | undefined>("readonly", (s) => s.get(id));
export const saveClip = (clip: Clip) => run("readwrite", (s) => s.put(clip));
export const deleteClip = (id: string) => run("readwrite", (s) => s.delete(id));

export async function listClips(): Promise<Clip[]> {
  const clips = (await run<Clip[]>("readonly", (s) => s.getAll())).sort((a, b) => a.addedAt - b.addedAt);
  for (const clip of clips) {
    // File caricati prima che esistessero i bank.
    if (clip.slot === undefined) {
      Object.assign(clip, { beats: 0, pad: null, bank: 0, slot: freeSlot(clips, 0) });
      await saveClip(clip);
    }
  }
  return clips;
}

function kindOf(file: File): ClipKind | null {
  if (file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name)) return "video";
  if (file.type.startsWith("image/")) return "image";
  if (file.type === "text/html" || /\.html?$/i.test(file.name)) return "html";
  return null;
}

function drawThumb(source: CanvasImageSource, width: number, height: number): string {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 480 / width);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.8);
}

const event = (target: EventTarget, name: string) =>
  new Promise<void>((resolve, reject) => {
    target.addEventListener(name, () => resolve(), { once: true });
    target.addEventListener("error", () => reject(new Error("decode")), { once: true });
  });

type Preview = { thumb: string | null; width: number; height: number };

async function preview(kind: ClipKind, blob: Blob): Promise<Preview> {
  if (kind === "html") return { thumb: null, width: 0, height: 0 };
  const url = URL.createObjectURL(blob);
  try {
    if (kind === "image") {
      const image = new Image();
      const loaded = event(image, "load");
      image.src = url;
      await loaded;
      // Un SVG senza dimensioni dichiarate può risultare 0×0.
      const width = image.naturalWidth || 480;
      const height = image.naturalHeight || 270;
      return { thumb: drawThumb(image, width, height), width, height };
    }
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    const loaded = event(video, "loadeddata");
    video.src = url;
    await loaded;
    // Alcuni file hanno audio leggibile ma un codec video che Chrome non apre.
    if (video.videoWidth === 0) throw new Error("decode");
    if (Number.isFinite(video.duration)) {
      const seeked = event(video, "seeked");
      video.currentTime = Math.min(1, video.duration / 2);
      await seeked;
    }
    const { videoWidth: width, videoHeight: height } = video;
    return { thumb: drawThumb(video, width, height), width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Controlla che il browser sappia aprire il file, poi lo salva su questo computer. */
export async function importFile(file: File, canvasWidth: number, place: Place): Promise<void> {
  const kind = kindOf(file);
  if (!kind) throw new Error(`${file.name}: formato non supportato. Usa video, immagini o pagine HTML.`);

  let info: Preview;
  try {
    info = await preview(kind, file);
  } catch {
    const hint = kind === "video" ? " Esportalo in MP4 con codec H.264." : "";
    throw new Error(`${file.name}: il browser non riesce ad aprirlo.${hint}`);
  }

  try {
    await saveClip({
      id: crypto.randomUUID(),
      name: file.name.replace(/\.[^.]+$/, ""),
      kind,
      blob: file,
      ...info,
      // I file larghi come l'uscita sono fatti per coprirla tutta, come in GrandVJ.
      target: info.width === canvasWidth ? WHOLE : EACH,
      fit: kind === "image" ? "contain" : "cover",
      beats: 0,
      pad: null,
      ...place,
      addedAt: Date.now(),
    });
  } catch {
    throw new Error(`${file.name}: non salvato, probabilmente manca spazio sul disco.`);
  }
}

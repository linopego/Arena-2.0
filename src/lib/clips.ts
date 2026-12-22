import { freeSlot, type Place } from "@/core/banks";
import type { ScreenMap } from "@/core/map";
import type { Entry } from "@/core/backup";
import { EACH, WHOLE, suggestTarget } from "@/core/show";
import { visualPage } from "@/core/visuals";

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
  /** Sul livello trasparente, sopra i loop. */
  over: boolean;
  /** "fill" stira il file fino a riempire tutto, deformandolo. */
  fit: "cover" | "contain" | "fill";
  /** Un'unica immagine allungata sui ledwall scelti, invece di ripeterla su ognuno. */
  spread: boolean;
  /** Se il file ha un audio, si sente. */
  sound: boolean;
  /** Secondi; 0 = non si sa. Manca nei video caricati prima che venisse letta. */
  duration?: number;
  /** Segue la musica quando "Loop a ritmo" è acceso; se manca decide il sito. */
  follow?: boolean;
  /** Animazione pronta del sito, e i suoi colori. */
  visual?: string;
  colors?: string;
  /** Battiti che il loop deve durare; 0 = velocità originale. */
  beats: number;
  /** Pad MIDI o tasto che lo lancia quando il suo bank è aperto. */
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
    // File caricati prima che esistessero il secondo livello, l'audio e la stesura.
    clip.over ??= false;
    clip.sound ??= true;
    clip.spread ??= false;
    // File caricati prima che esistessero i bank.
    if (clip.slot === undefined) {
      Object.assign(clip, { beats: 0, pad: null, bank: 0, slot: freeSlot(clips, 0) });
      await saveClip(clip);
    }
  }
  return clips;
}

/** Sostituisce tutti i file in un'unica operazione: o riesce per intero o non cambia nulla. */
export const replaceClips = (clips: Clip[]) =>
  run("readwrite", (store) => {
    const cleared = store.clear();
    for (const clip of clips) store.put(clip);
    return cleared;
  });

/** Rilegge una grafica da una copia di sicurezza, scartando i valori non validi. */
export function parseClip({ meta, blob }: Entry): Clip {
  const m = meta as Partial<Clip>;
  if (typeof m.id !== "string" || !["video", "image", "html"].includes(m.kind!)) {
    throw new Error("La copia contiene una grafica non valida: non ho cambiato nulla.");
  }
  const count = (n: unknown) => (Number.isInteger(n) && (n as number) >= 0 ? (n as number) : 0);
  return {
    id: m.id,
    name: String(m.name ?? "Senza nome"),
    kind: m.kind!,
    blob,
    thumb: typeof m.thumb === "string" && m.thumb.startsWith("data:image/") ? m.thumb : null,
    width: count(m.width),
    height: count(m.height),
    target: typeof m.target === "string" ? m.target : EACH,
    over: m.over === true,
    fit: m.fit === "contain" || m.fit === "fill" ? m.fit : "cover",
    spread: m.spread === true,
    ...(Number.isFinite(m.duration) && { duration: m.duration }),
    sound: m.sound !== false,
    ...(typeof m.follow === "boolean" && { follow: m.follow }),
    ...(typeof m.visual === "string" && { visual: m.visual }),
    ...(typeof m.colors === "string" && { colors: m.colors }),
    beats: count(m.beats),
    pad: typeof m.pad === "string" ? m.pad : null,
    bank: count(m.bank),
    slot: count(m.slot),
    addedAt: count(m.addedAt),
  };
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

type Preview = { thumb: string | null; width: number; height: number; duration?: number };

/** I video registrati dal browser non dichiarano la durata: si scopre saltando alla fine. */
async function durationOf(video: HTMLVideoElement): Promise<number> {
  if (video.duration === Infinity) {
    const known = new Promise<void>((resolve) => {
      video.addEventListener("durationchange", () => video.duration !== Infinity && resolve());
      setTimeout(resolve, 3000);
    });
    video.currentTime = Number.MAX_SAFE_INTEGER;
    await known;
  }
  return Number.isFinite(video.duration) ? video.duration : 0;
}

/** Legge la durata dei video caricati prima che venisse salvata. Restituisce true se ha cambiato qualcosa. */
export async function fillDurations(clips: Clip[]): Promise<boolean> {
  const missing = clips.filter((c) => c.kind === "video" && c.duration === undefined);
  for (const { id, blob } of missing) {
    const url = URL.createObjectURL(blob);
    const video = document.createElement("video");
    video.preload = "metadata";
    let duration = 0;
    try {
      const loaded = event(video, "loadedmetadata");
      video.src = url;
      await loaded;
      duration = await durationOf(video);
    } catch {
      // Illeggibile: resta senza durata.
    }
    video.removeAttribute("src");
    URL.revokeObjectURL(url);
    const clip = await getClip(id); // riletta: nel frattempo può essere cambiata
    if (clip) await saveClip({ ...clip, duration });
  }
  return missing.length > 0;
}

export async function preview(kind: ClipKind, blob: Blob): Promise<Preview> {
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
    return { thumb: drawThumb(video, width, height), width, height, duration: await durationOf(video) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Controlla che il browser sappia aprire il file, poi lo salva su questo computer. */
export async function importFile(file: File, map: ScreenMap, place: Place): Promise<string> {
  const kind = kindOf(file);
  if (!kind) throw new Error(`${file.name}: formato non supportato. Usa video, immagini o pagine HTML.`);

  let info: Preview;
  try {
    info = await preview(kind, file);
  } catch {
    const hint = kind === "video" ? " Esportalo in MP4 con codec H.264." : "";
    throw new Error(`${file.name}: il browser non riesce ad aprirlo.${hint}`);
  }

  const id = crypto.randomUUID();
  try {
    await saveClip({
      id,
      name: file.name.replace(/\.[^.]+$/, ""),
      kind,
      blob: file,
      ...info,
      target: suggestTarget(map, { name: file.name, kind, ...info }),
      over: kind === "image" && /logo/i.test(file.name),
      fit: kind === "image" ? "contain" : "cover",
      spread: false,
      sound: true,
      beats: 0,
      pad: null,
      ...place,
      addedAt: Date.now(),
    });
  } catch {
    throw new Error(`${file.name}: non salvato, probabilmente manca spazio sul disco.`);
  }
  return id;
}

/** Una delle animazioni pronte. La pagina si salva comunque, come ogni altro file. */
export function visualClip({ id, name, thumb }: { id: string; name: string; thumb: string | null }, place: Place): Clip {
  return {
    id: crypto.randomUUID(),
    name,
    kind: "html",
    blob: new Blob([visualPage(id) ?? ""], { type: "text/html" }),
    thumb,
    width: 0,
    height: 0,
    target: WHOLE,
    over: false,
    fit: "cover",
    spread: false,
    sound: false,
    visual: id,
    beats: 0,
    pad: null,
    ...place,
    addedAt: Date.now(),
  };
}

/** Lettura e scrittura dei file MP4/MOV: solo quello che serve per rifare la parte video e copiare l'audio com'è. */

export type Read = (offset: number, size: number) => Promise<Uint8Array>;

export type Sample = {
  offset: number;
  size: number;
  /** Secondi, dall'inizio del filmato. */
  time: number;
  key: boolean;
};

export type VideoTrack = { codec: string; description: Uint8Array; matrix: Uint8Array; samples: Sample[] };

export type AudioTrack = {
  id: number;
  /** La traccia originale, da riscrivere cambiando solo le posizioni dei dati. */
  trak: Uint8Array;
  chunks: { offset: number; size: number }[];
};

export type Movie = {
  timescale: number;
  /** Secondi. */
  duration: number;
  video: VideoTrack;
  audio: AudioTrack | null;
};

/** `time` in secondi: i telefoni non registrano a passo costante. */
export type Encoded = { data: Uint8Array; key: boolean; time: number };

type Box = { type: string; start: number; body: number; end: number };

const UNSUPPORTED = "formato non gestito";
const VIDEO_ENTRY = 86; // byte prima delle scatole interne, in una voce video di stsd
const COPYABLE_AUDIO = ["mp4a", ".mp3", "Opus", "fLaC", "ac-3", "ec-3"];

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const text = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));

function boxes(b: Uint8Array, from = 0, to = b.length): Box[] {
  const v = view(b);
  const list: Box[] = [];
  for (let at = from; at + 8 <= to; ) {
    let size = v.getUint32(at);
    let body = at + 8;
    if (size === 1) {
      size = Number(v.getBigUint64(at + 8));
      body = at + 16;
    } else if (size === 0) size = to - at;
    if (size < body - at || at + size > to) break;
    list.push({ type: text(b, at + 4), start: at, body, end: at + size });
    at += size;
  }
  return list;
}

/** Scende di scatola in scatola; restituisce il contenuto dell'ultima. */
function find(b: Uint8Array, ...path: string[]): Uint8Array | null {
  let current: Uint8Array | null = b;
  for (const type of path) {
    const box: Box | undefined = boxes(current).find((x) => x.type === type);
    if (!box) return null;
    current = current.subarray(box.body, box.end);
  }
  return current;
}

function need(b: Uint8Array, ...path: string[]): Uint8Array {
  const found = find(b, ...path);
  if (!found) throw new Error(UNSUPPORTED);
  return found;
}

/** mvhd e mdhd hanno gli stessi campi nello stesso ordine. */
function clock(header: Uint8Array): { timescale: number; duration: number } {
  const v = view(header);
  const long = header[0] === 1;
  const timescale = v.getUint32(long ? 20 : 12);
  return { timescale, duration: (long ? Number(v.getBigUint64(24)) : v.getUint32(16)) / timescale };
}

async function findMoov(size: number, read: Read): Promise<Uint8Array> {
  for (let at = 0; at + 8 <= size; ) {
    const head = await read(at, Math.min(16, size - at));
    const v = view(head);
    let length = v.getUint32(0);
    if (length === 1 && head.length === 16) length = Number(v.getBigUint64(8));
    else if (length === 0) length = size - at;
    if (length < 8) break;
    if (text(head, 4) === "moov") {
      const box = await read(at, length);
      return box.slice(boxes(box)[0]?.body ?? 8);
    }
    at += length;
  }
  throw new Error(UNSUPPORTED);
}

function chunkOffsets(stbl: Uint8Array): number[] {
  const long = find(stbl, "co64");
  const table = long ?? need(stbl, "stco");
  const v = view(table);
  return Array.from({ length: v.getUint32(4) }, (_, i) => (long ? Number(v.getBigUint64(8 + i * 8)) : v.getUint32(8 + i * 4)));
}

function sampleSizes(stbl: Uint8Array): { count: number; size: (i: number) => number } {
  const v = view(need(stbl, "stsz"));
  const fixed = v.getUint32(4);
  return { count: v.getUint32(8), size: (i) => fixed || v.getUint32(12 + i * 4) };
}

/** Quanti campioni contiene ogni blocco di dati. */
function samplesPerChunk(stbl: Uint8Array, chunks: number): number[] {
  const v = view(need(stbl, "stsc"));
  const entries = v.getUint32(4);
  const result: number[] = [];
  for (let i = 0; i < entries; i++) {
    const until = i + 1 < entries ? v.getUint32(8 + (i + 1) * 12) - 1 : chunks;
    while (result.length < until) result.push(v.getUint32(12 + i * 12));
  }
  return result;
}

/** Coppie (quantità, valore) di stts e ctts, distese. */
function runs(table: Uint8Array): number[] {
  const v = view(table);
  const values: number[] = [];
  for (let i = 0, n = v.getUint32(4); i < n; i++) {
    const count = v.getUint32(8 + i * 8);
    const value = v.getInt32(12 + i * 8);
    for (let k = 0; k < count; k++) values.push(value);
  }
  return values;
}

/** Punto della traccia da cui parte il filmato, nella scala della traccia. */
function mediaStart(trak: Uint8Array): number {
  const elst = find(trak, "edts", "elst");
  if (!elst) return 0;
  const v = view(elst);
  const long = elst[0] === 1;
  for (let i = 0, n = v.getUint32(4); i < n; i++) {
    const start = long ? Number(v.getBigInt64(8 + i * 20 + 8)) : v.getInt32(8 + i * 12 + 4);
    if (start >= 0) return start;
  }
  return 0;
}

const hex = (n: number) => n.toString(16).padStart(2, "0");

export function codecString(type: string, d: Uint8Array): string {
  if (type.startsWith("avc")) return `${type}.${hex(d[1])}${hex(d[2])}${hex(d[3])}`;
  // HEVC: profilo, compatibilità (bit al contrario), livello, vincoli senza zeri finali.
  let compatibility = 0;
  const flags = view(d).getUint32(2);
  for (let i = 0; i < 32; i++) if (flags & (1 << i)) compatibility |= 1 << (31 - i);
  const constraints = [...d.subarray(6, 12)];
  while (constraints.at(-1) === 0) constraints.pop();
  return [
    type,
    `${["", "A", "B", "C"][d[1] >> 6]}${d[1] & 31}`,
    (compatibility >>> 0).toString(16),
    `${d[1] & 32 ? "H" : "L"}${d[12]}`,
    ...constraints.map((c) => c.toString(16)),
  ].join(".");
}

function readVideo(trak: Uint8Array): VideoTrack {
  const stbl = need(trak, "mdia", "minf", "stbl");
  const stsd = need(stbl, "stsd");
  const entry = boxes(stsd, 8)[0];
  const config = { avc1: "avcC", avc3: "avcC", hvc1: "hvcC", hev1: "hvcC" }[entry?.type ?? ""];
  if (!config) throw new Error(UNSUPPORTED);
  const inner = stsd.subarray(entry.start + VIDEO_ENTRY, entry.end);
  const description = need(inner, config).slice();

  const { timescale } = clock(need(trak, "mdia", "mdhd"));
  const start = mediaStart(trak);
  const durations = runs(need(stbl, "stts"));
  const ctts = find(stbl, "ctts");
  const shifts = ctts ? runs(ctts) : null;
  const stss = find(stbl, "stss");
  const keys = stss && new Set(Array.from({ length: view(stss).getUint32(4) }, (_, i) => view(stss).getUint32(8 + i * 4) - 1));
  const sizes = sampleSizes(stbl);
  const offsets = chunkOffsets(stbl);
  const samples: Sample[] = [];
  let clockTime = 0;
  samplesPerChunk(stbl, offsets.length).forEach((count, chunk) => {
    let offset = offsets[chunk];
    for (let k = 0; k < count && samples.length < sizes.count; k++) {
      const i = samples.length;
      const size = sizes.size(i);
      samples.push({ offset, size, time: (clockTime + (shifts?.[i] ?? 0) - start) / timescale, key: keys ? keys.has(i) : true });
      offset += size;
      clockTime += durations[i] ?? 0;
    }
  });
  if (samples.length === 0) throw new Error(UNSUPPORTED);
  const tkhd = need(trak, "tkhd");
  const matrix = tkhd[0] === 1 ? 52 : 40;
  return { codec: codecString(entry.type, description), description, matrix: tkhd.slice(matrix, matrix + 36), samples };
}

function readAudio(trak: Uint8Array): AudioTrack {
  const stbl = need(trak, "mdia", "minf", "stbl");
  // Meglio fermarsi che restituire un video rimasto senza audio.
  if (!COPYABLE_AUDIO.includes(boxes(need(stbl, "stsd"), 8)[0]?.type)) throw new Error(UNSUPPORTED);
  const offsets = chunkOffsets(stbl);
  const sizes = sampleSizes(stbl);
  let i = 0;
  const chunks = samplesPerChunk(stbl, offsets.length).map((count, chunk) => {
    let size = 0;
    for (let k = 0; k < count && i < sizes.count; k++) size += sizes.size(i++);
    return { offset: offsets[chunk], size };
  });
  const tkhd = need(trak, "tkhd");
  return { id: view(tkhd).getUint32(tkhd[0] === 1 ? 20 : 12), trak: trak.slice(), chunks };
}

export async function readMovie(size: number, read: Read): Promise<Movie> {
  const moov = await findMoov(size, read);
  if (find(moov, "mvex")) throw new Error(UNSUPPORTED); // file a frammenti
  const { timescale, duration } = clock(need(moov, "mvhd"));
  const tracks = boxes(moov)
    .filter((b) => b.type === "trak")
    .map((b) => moov.subarray(b.body, b.end));
  const of = (kind: string) => tracks.find((t) => text(need(t, "mdia", "hdlr"), 8) === kind);
  const video = of("vide");
  if (!video || !(duration > 0)) throw new Error(UNSUPPORTED);
  const audio = of("soun");
  return { timescale, duration, video: readVideo(video), audio: audio ? readAudio(audio) : null };
}

// Scrittura

const u16 = (...n: number[]) => new Uint8Array(n.flatMap((x) => [(x >>> 8) & 255, x & 255]));
const u32 = (...n: number[]) => new Uint8Array(n.flatMap((x) => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]));
const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

function concat(parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    result.set(p, at);
    at += p.length;
  }
  return result;
}

const box = (type: string, ...parts: Uint8Array[]) => {
  const body = concat(parts);
  return concat([u32(body.length + 8), ascii(type), body]);
};

const IDENTITY = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
const VIDEO_TIMESCALE = 90000;

/** Riscrive la traccia audio con le nuove posizioni; lascia fuori i rimandi ad altre tracce, che non ci sono più. */
function moveAudio(b: Uint8Array, offsets: number[]): Uint8Array {
  return concat(
    boxes(b).flatMap(({ type, start, body, end }) => {
      if (type === "tref") return [];
      if (type === "stco" || type === "co64") return [box("stco", u32(0, offsets.length, ...offsets))];
      if (["mdia", "minf", "stbl"].includes(type)) return [box(type, moveAudio(b.subarray(body, end), offsets))];
      return [b.subarray(start, end)];
    }),
  );
}

export type NewVideo = {
  width: number;
  height: number;
  /** Configurazione H.264 (avcC). */
  description: Uint8Array;
  /** Quanto resta l'ultimo fotogramma, in secondi. */
  frameTime: number;
  frames: Encoded[];
};

/**
 * Compone il nuovo file: indice davanti, poi audio e video alternati, così il browser non salta avanti e indietro.
 * `audio` contiene i dati dei blocchi della traccia originale, nello stesso ordine.
 */
export function writeMovie(movie: Movie, video: NewVideo, audio: Uint8Array[]): Uint8Array[] {
  const { frames, frameTime, width, height } = video;
  const groups: number[] = [];
  frames.forEach((f, i) => (f.key || i === 0 ? groups.push(1) : groups[groups.length - 1]++));

  const order: { time: number; audio: boolean; parts: Uint8Array[] }[] = [];
  let first = 0;
  for (const count of groups) {
    order.push({ time: frames[first].time, audio: false, parts: frames.slice(first, first + count).map((f) => f.data) });
    first += count;
  }
  audio.forEach((data, i) => order.push({ time: (i / audio.length) * movie.duration, audio: true, parts: [data] }));
  order.sort((a, b) => a.time - b.time);

  const ftyp = box("ftyp", ascii("isom"), u32(512), ascii("isomavc1mp41"));
  const movieDuration = Math.round(movie.duration * movie.timescale);
  const videoId = movie.audio?.id === 1 ? 2 : 1;
  const tick = (i: number) => Math.round((i < frames.length ? frames[i].time : frames[i - 1].time + frameTime) * VIDEO_TIMESCALE);

  const moov = (from: number) => {
    const videoAt: number[] = [];
    const audioAt: number[] = [];
    let at = from;
    for (const item of order) {
      (item.audio ? audioAt : videoAt).push(at);
      for (const p of item.parts) at += p.length;
    }
    const entry = box(
      "avc1",
      u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1),
      new Uint8Array(32), u16(24, 0xffff),
      box("avcC", video.description),
    );
    const stbl = box(
      "stbl",
      box("stsd", u32(0, 1), entry),
      box("stts", u32(0, frames.length), concat(frames.map((_, i) => u32(1, tick(i + 1) - tick(i))))),
      box("stss", u32(0, frames.filter((f) => f.key).length), concat(frames.flatMap((f, i) => (f.key ? [u32(i + 1)] : [])))),
      box("stsc", u32(0, groups.length), concat(groups.map((count, i) => u32(i + 1, count, 1)))),
      box("stsz", u32(0, 0, frames.length), concat(frames.map((f) => u32(f.data.length)))),
      box("stco", u32(0, videoAt.length), concat(videoAt.map((o) => u32(o)))),
    );
    const trak = box(
      "trak",
      box("tkhd", u32(3, 0, 0, videoId, 0, movieDuration, 0, 0, 0, 0), movie.video.matrix, u32(width * 65536, height * 65536)),
      box(
        "mdia",
        box("mdhd", u32(0, 0, 0, VIDEO_TIMESCALE, tick(frames.length)), u16(0x55c4, 0)),
        box("hdlr", u32(0, 0), ascii("vide"), u32(0, 0, 0), new Uint8Array(1)),
        box("minf", box("vmhd", u32(1, 0, 0)), box("dinf", box("dref", u32(0, 1), box("url ", u32(1)))), stbl),
      ),
    );
    return box(
      "moov",
      box("mvhd", u32(0, 0, 0, movie.timescale, movieDuration, 0x10000), u16(0x100, 0), u32(0, 0), IDENTITY, new Uint8Array(24), u32(Math.max(videoId, movie.audio?.id ?? 0) + 1)),
      trak,
      ...(movie.audio ? [box("trak", moveAudio(movie.audio.trak, audioAt))] : []),
    );
  };

  const from = ftyp.length + moov(0).length + 8;
  const data = order.flatMap((item) => item.parts);
  const total = data.reduce((n, p) => n + p.length, 0);
  if (from + total > 0xffffffff) throw new Error("troppo lungo");
  return [ftyp, moov(from), u32(total + 8), ascii("mdat"), ...data];
}

/**
 * Copia di sicurezza in un solo file: intestazione JSON seguita dai file originali, uno dopo
 * l'altro. I Blob non passano dalla memoria, quindi va bene anche con molti video.
 */
const MAGIC = "REGIA1\n";
const PREFIX = MAGIC.length + 4;
const MAX_HEADER = 200_000_000;

export type Entry = { meta: Record<string, unknown>; blob: Blob };
export type Backup = { createdAt: number; settings: Record<string, unknown>; entries: Entry[] };

export function pack({ createdAt, settings, entries }: Backup): Blob {
  const files = entries.map(({ meta, blob }) => ({ meta, size: blob.size, type: blob.type }));
  const header = new TextEncoder().encode(JSON.stringify({ createdAt, settings, files }));
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, header.length, true);
  return new Blob([MAGIC, length.buffer, header, ...entries.map((e) => e.blob)]);
}

export async function unpack(file: Blob): Promise<Backup> {
  const start = await file.slice(0, PREFIX).arrayBuffer();
  if (new TextDecoder().decode(start.slice(0, MAGIC.length)) !== MAGIC) {
    throw new Error("Questo file non è una copia di sicurezza di Regia Gelsi.");
  }
  const damaged = new Error("La copia è incompleta o rovinata: non ho cambiato nulla.");
  const length = new DataView(start).getUint32(MAGIC.length, true);
  if (length > MAX_HEADER) throw damaged;

  let header;
  try {
    header = JSON.parse(await file.slice(PREFIX, PREFIX + length).text());
  } catch {
    throw damaged;
  }
  if (!Array.isArray(header?.files)) throw damaged;

  let offset = PREFIX + length;
  const entries = header.files.map((f: { meta: Record<string, unknown>; size: number; type: string }) => {
    if (!Number.isInteger(f?.size) || f.size < 0 || typeof f.meta !== "object" || f.meta === null) throw damaged;
    const blob = file.slice(offset, (offset += f.size), String(f.type));
    return { meta: f.meta, blob };
  });
  if (offset !== file.size) throw damaged;
  return { createdAt: Number(header.createdAt) || 0, settings: header.settings ?? {}, entries };
}

import { pack, unpack, type Backup } from "@/core/backup";
import { dropClips } from "./actions";
import { listClips, parseClip, replaceClips } from "./clips";
import { adjustState, autoState, backupState, banksState, controlPads, mapState, musicState, placementState } from "./shared-state";

const SETTINGS = { map: mapState, banks: banksState, pads: controlPads, auto: autoState, placement: placementState, adjust: adjustState, music: musicState };

export async function downloadBackup() {
  const createdAt = Date.now();
  const entries = (await listClips()).map(({ blob, ...meta }) => ({ meta, blob }));
  const settings = Object.fromEntries(Object.entries(SETTINGS).map(([name, state]) => [name, state.get()]));
  const url = URL.createObjectURL(pack({ createdAt, settings, entries }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `regia-gelsi-${new Date(createdAt).toLocaleDateString("sv")}.regia`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 600_000); // il salvataggio di molti video può durare
  backupState.set(createdAt);
}

export const readBackup = (file: File): Promise<Backup> => unpack(file);

/** Sostituisce tutto con la copia. Se qualcosa non va, i file presenti restano come sono. */
export async function restoreBackup(backup: Backup) {
  const clips = backup.entries.map(parseClip);
  try {
    await replaceClips(clips);
  } catch {
    throw new Error("Copia non caricata, probabilmente manca spazio sul disco. Le grafiche di prima ci sono ancora.");
  }
  for (const [name, state] of Object.entries(SETTINGS)) {
    if (backup.settings[name] !== undefined) state.restore(backup.settings[name]);
  }
  autoState.set({ ...autoState.get(), on: false });
  const ids = new Set(clips.map((c) => c.id));
  dropClips((id) => !ids.has(id));
}

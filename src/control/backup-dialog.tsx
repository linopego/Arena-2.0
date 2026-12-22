"use client";

import { useRef, useState } from "react";
import type { Backup } from "@/core/backup";
import { downloadBackup, readBackup, restoreBackup } from "@/lib/backup";
import { backupState } from "@/lib/shared-state";
import { Dialog } from "./dialog";

const when = (time: number) => new Date(time).toLocaleString("it-IT", { dateStyle: "long", timeStyle: "short" });
const graphics = (n: number) => (n === 1 ? "1 grafica" : `${n} grafiche`);

export function BackupDialog({ count, onRestored, onClose }: {
  count: number;
  onRestored: () => Promise<void>;
  onClose: () => void;
}) {
  const last = backupState.use();
  const picker = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Backup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <Dialog title="Copia di sicurezza" onClose={onClose}>
      <p>Un solo file con tutte le grafiche, i bank, i pad, i tasti e la mappa. Tienilo su una chiavetta o su Drive.</p>
      <p className="mt-2 text-sm text-neutral-400">{last ? `Ultima copia: ${when(last)}.` : "Non hai ancora fatto una copia."}</p>

      <div className="mt-5 flex gap-3">
        <button
          className="btn btn-primary"
          disabled={busy || count === 0}
          onClick={() => attempt(async () => {
            await downloadBackup();
            setDone("Copia inviata ai download di Chrome: aspetta che finisca prima di chiudere.");
          })}
        >
          Scarica la copia ({graphics(count)})
        </button>
        <button className="btn" disabled={busy} onClick={() => picker.current?.click()}>Carica una copia</button>
      </div>

      {found && (
        <div className="mt-5 rounded-lg border border-amber-700 p-4">
          <p>
            Copia del {when(found.createdAt)} con {graphics(found.entries.length)}.{" "}
            {count > 0 && `Prende il posto di tutto quello che c'è ora su questo PC (${graphics(count)}).`}
          </p>
          <div className="mt-3 flex gap-3">
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => attempt(async () => {
                await restoreBackup(found);
                await onRestored();
                setFound(null);
                setDone("Copia caricata.");
              })}
            >
              {count > 0 ? "Sostituisci tutto" : "Carica"}
            </button>
            <button className="btn" disabled={busy} onClick={() => setFound(null)}>Annulla</button>
          </div>
        </div>
      )}
      <p role="status" className="mt-3 text-sm text-neutral-400">{busy ? "Un momento…" : done}</p>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      <input
        ref={picker}
        type="file"
        hidden
        accept=".regia"
        aria-label="File della copia"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          setFound(null);
          if (file) attempt(async () => setFound(await readBackup(file)));
        }}
      />
    </Dialog>
  );
}

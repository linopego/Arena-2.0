"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WHOLE, TEST_PATTERN, isOnAir, launch, stopAll, stopClip } from "@/core/show";
import { deleteClip, importFile, listClips, saveClip, type Clip } from "@/lib/clips";
import { mapState, showState } from "@/lib/shared-state";
import { OUTPUT_LOCK } from "@/output/output-view";
import { ClipCard } from "./clip-card";
import { MapDialog } from "./map-dialog";

type ScreenDetails = { screens: Screen[]; currentScreen: Screen };
type PlacedScreen = Screen & { availLeft: number; availTop: number };

/** Apre l'uscita sul secondo monitor, se il browser permette di sapere dov'è. */
async function openOutput(): Promise<string | null> {
  let place = "width=1280,height=400";
  const api = (window as { getScreenDetails?: () => Promise<ScreenDetails> }).getScreenDetails;
  if (api) {
    try {
      const { screens, currentScreen } = await api.call(window);
      const other = screens.find((s) => s !== currentScreen) as PlacedScreen | undefined;
      if (other) place = `left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight}`;
    } catch {
      // Permesso negato: la finestra si sposta a mano.
    }
  }
  const win = window.open("/output", "regia-output", `popup,${place}`);
  return win ? null : "Il browser ha bloccato la finestra dell'uscita. Premi di nuovo o consenti i popup per questo sito.";
}

function useOutputOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = async () => {
      const locks = await navigator.locks?.query();
      setOpen(locks?.held?.some((l) => l.name === OUTPUT_LOCK) ?? false);
    };
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, []);
  return open;
}

export function ControlPanel() {
  const show = showState.use();
  const map = mapState.use();
  const outputOpen = useOutputOpen();
  const [clips, setClips] = useState<Clip[] | null>(null);
  const [messages, setMessages] = useState<string[]>([]);
  const [importing, setImporting] = useState(0);
  const [editing, setEditing] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [wrongHost, setWrongHost] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const refresh = useCallback(
    () => listClips().then(setClips, () => setMessages(["Impossibile leggere i file salvati in questo browser."])),
    [],
  );

  useEffect(() => {
    refresh();
    const stable = process.env.STABLE_HOST;
    setWrongHost(!!stable && location.host !== stable);
  }, [refresh]);

  const addFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setMessages([]);
      setImporting(files.length);
      // Chiede al browser di non cancellare i file per fare spazio.
      navigator.storage?.persist?.().catch(() => {});
      const problems: string[] = [];
      for (const file of files) {
        await importFile(file, mapState.get().width).catch((e: Error) => problems.push(e.message));
        setImporting((n) => n - 1);
        await refresh();
      }
      setMessages(problems);
    },
    [refresh],
  );

  useEffect(() => {
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      addFiles([...(e.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [addFiles]);

  const toggle = (clipId: string, target: string) => {
    const now = showState.get();
    showState.set(
      isOnAir(now, clipId)
        ? stopClip(now, clipId)
        : launch(now, map, { key: crypto.randomUUID(), clipId, startedAt: Date.now() }, target),
    );
  };

  const change = async (clip: Clip, patch: Partial<Clip>) => {
    await saveClip({ ...clip, ...patch });
    await refresh();
  };

  const remove = async (clip: Clip) => {
    if (!confirm(`Eliminare "${clip.name}" da questo computer?`)) return;
    showState.set(stopClip(showState.get(), clip.id));
    await deleteClip(clip.id);
    await refresh();
  };

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-5">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Regia Gelsi</h1>
        <span className={`text-sm ${outputOpen ? "text-green-400" : "text-neutral-400"}`}>
          {outputOpen ? "Uscita aperta" : "Uscita chiusa"}
        </span>
        <button className="btn" onClick={() => setMapOpen(true)}>Mappa schermi</button>
        <button
          className={`btn ${outputOpen ? "" : "btn-primary"}`}
          onClick={async () => {
            const problem = await openOutput();
            setMessages(problem ? [problem] : []);
          }}
        >
          Apri sui ledwall
        </button>
      </header>

      {wrongHost && (
        <p className="rounded-lg border border-amber-700 px-4 py-3 text-sm text-amber-200">
          Questo è un indirizzo temporaneo: i file caricati qui non li ritrovi nelle prossime versioni. Usa sempre{" "}
          <a className="underline" href={`https://${process.env.STABLE_HOST}`}>{process.env.STABLE_HOST}</a>.
        </p>
      )}

      <iframe
        src="/output?fit=1"
        title="Anteprima dell'uscita"
        tabIndex={-1}
        className="pointer-events-none w-full rounded-lg border border-neutral-800 bg-black"
        style={{ aspectRatio: `${map.width} / ${map.height}` }}
      />

      <section aria-label="Comandi" className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <button
          aria-pressed={show.blackout}
          onClick={() => showState.set({ ...show, blackout: !show.blackout })}
          className={`rounded-lg px-8 py-4 text-lg font-semibold ${
            show.blackout ? "bg-red-600 text-white" : "border border-neutral-600 hover:bg-neutral-900"
          }`}
        >
          {show.blackout ? "Blackout attivo" : "Blackout"}
        </button>
        <label className="flex min-w-60 flex-1 items-center gap-3">
          Luminosità
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(show.dimmer * 100)}
            onChange={(e) => showState.set({ ...show, dimmer: Number(e.target.value) / 100 })}
            className="h-8 flex-1 accent-red-500"
          />
          <span className="w-12 text-right tabular-nums">{Math.round(show.dimmer * 100)}%</span>
        </label>
        <label className="flex items-center gap-3">
          Dissolvenza
          <select
            value={show.fadeMs}
            onChange={(e) => showState.set({ ...show, fadeMs: Number(e.target.value) })}
            className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5"
          >
            <option value={0}>Stacco</option>
            <option value={500}>0,5 s</option>
            <option value={1000}>1 s</option>
            <option value={2000}>2 s</option>
            <option value={4000}>4 s</option>
          </select>
        </label>
        <button className="btn" onClick={() => showState.set(stopAll(show))}>Togli tutto</button>
        <button
          className={`btn ${isOnAir(show, TEST_PATTERN) ? "border-red-500" : ""}`}
          aria-pressed={isOnAir(show, TEST_PATTERN)}
          onClick={() => toggle(TEST_PATTERN, WHOLE)}
        >
          Pattern di test
        </button>
      </section>

      {messages.length > 0 && (
        <ul role="alert" className="rounded-lg border border-red-800 px-4 py-3 text-sm text-red-300">
          {messages.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}

      <section aria-label="Contenuti">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="mr-auto text-lg font-medium">Contenuti</h2>
          {importing > 0 && <span className="text-sm text-neutral-400">Caricamento, ne mancano {importing}</span>}
          {!!clips?.length && (
            <button className="btn" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              {editing ? "Fine" : "Modifica"}
            </button>
          )}
          <button className="btn btn-primary" onClick={() => picker.current?.click()}>Aggiungi file</button>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            accept="video/*,image/*,.html,.htm"
            onChange={(e) => {
              addFiles([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>

        {clips?.length === 0 && (
          <p className="rounded-xl border-2 border-dashed border-neutral-700 px-6 py-14 text-center text-neutral-400">
            Trascina qui loop, immagini o pagine HTML. Poi premi su un contenuto per mandarlo in onda.
          </p>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] items-start gap-4">
          {clips?.map((clip) => (
            <ClipCard
              key={clip.id}
              clip={clip}
              map={map}
              onAir={isOnAir(show, clip.id)}
              editing={editing}
              onToggle={() => toggle(clip.id, clip.target)}
              onChange={(patch) => change(clip, patch)}
              onDelete={() => remove(clip)}
            />
          ))}
        </ul>
      </section>

      {mapOpen && <MapDialog onClose={() => setMapOpen(false)} />}
    </main>
  );
}

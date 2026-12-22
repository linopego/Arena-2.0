"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { freeSlot, move, type Place } from "@/core/banks";
import { usedArea } from "@/core/map";
import { TEST_PATTERN, WHOLE, isOnAir, launch, stopAll, stopClip } from "@/core/show";
import { addTap, bpmFromTaps } from "@/core/tempo";
import { deleteClip, importFile, listClips, saveClip, type Clip } from "@/lib/clips";
import { goFullscreen, openOutput, useOutputOpen } from "@/lib/output-window";
import { banksState, controlPads, mapState, outputInfo, pinState, showState, tempoState, type ControlName } from "@/lib/shared-state";
import { useAudioTempo } from "@/lib/use-audio-tempo";
import { isNote, useMidi } from "@/lib/use-midi";
import { usePhoneLink, type PhoneCommand } from "@/lib/use-phone-link";
import { ClipGrid } from "./clip-grid";
import { Inspector } from "./inspector";
import { MapDialog } from "./map-dialog";
import { Master } from "./master";
import { PadsDialog } from "./pads-dialog";
import { PhoneDialog } from "./phone-dialog";

type Learning = { clipId: string } | { control: ControlName } | null;

function toggle(clipId: string, target: string) {
  const show = showState.get();
  const play = { key: crypto.randomUUID(), clipId, startedAt: Date.now() };
  showState.set(isOnAir(show, clipId) ? stopClip(show, clipId) : launch(show, mapState.get(), play, target));
}

function changeBank(step: number) {
  const banks = banksState.get();
  const count = banks.names.length;
  banksState.set({ ...banks, current: (banks.current + step + count) % count });
}

export function ControlPanel() {
  const show = showState.use();
  const map = mapState.use();
  const banks = banksState.use();
  const tempo = tempoState.use();
  const pin = pinState.use();
  const outputOpen = useOutputOpen();
  const outputFull = outputInfo.use().full;
  const audio = useAudioTempo();

  const [clips, setClips] = useState<Clip[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [learning, setLearning] = useState<Learning>(null);
  const [dialog, setDialog] = useState<"map" | "pads" | "phone" | null>(null);
  const [messages, setMessages] = useState<string[]>([]);
  const [importing, setImporting] = useState(0);
  const [wrongHost, setWrongHost] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const pickSlot = useRef(0);
  const taps = useRef<Record<"panel" | "phone", number[]>>({ panel: [], phone: [] });

  const refresh = useCallback(
    () => listClips().then(setClips, () => setMessages(["Impossibile leggere i file salvati in questo browser."])),
    [],
  );

  useEffect(() => {
    refresh();
    const stable = process.env.STABLE_HOST;
    setWrongHost(!!stable && location.host !== stable);
  }, [refresh]);

  const save = async (...changed: Clip[]) => {
    for (const clip of changed) await saveClip(clip);
    await refresh();
  };

  const addFiles = async (files: File[], from: number) => {
    if (files.length === 0) return;
    setMessages([]);
    setImporting(files.length);
    // Chiede al browser di non cancellare i file per fare spazio.
    navigator.storage?.persist?.().catch(() => {});
    const bank = banksState.get().current;
    const problems: string[] = [];
    let added: string | null = null;
    for (const file of files) {
      try {
        const slot = freeSlot(await listClips(), bank, from);
        added = await importFile(file, mapState.get(), { bank, slot });
      } catch (error) {
        problems.push((error as Error).message);
      }
      setImporting((n) => n - 1);
      await refresh();
    }
    setMessages(problems);
    // Mostra subito dove andrà il file, così si corregge prima di mandarlo in onda.
    if (added) setSelectedId(added);
  };

  useEffect(() => {
    // Un file lasciato fuori dalla griglia non deve sostituire la pagina.
    const ignore = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);

  /** `at` viene dall'orologio di chi batte; il battito parte da quando arriva qui. */
  const tap = (source: "panel" | "phone", at: number) => {
    audio.stop(); // chi batte a mano ha la precedenza sull'ascolto
    taps.current[source] = addTap(taps.current[source], at);
    const bpm = bpmFromTaps(taps.current[source]) ?? tempoState.get().bpm;
    tempoState.set({ bpm, beatAt: Date.now() });
  };

  const change = async (clip: Clip, patch: Partial<Clip>) => {
    const updated = { ...clip, ...patch };
    await save(updated);
    const now = showState.get();
    const playing = now.base?.clipId === clip.id ? now.base : Object.values(now.screens).find((p) => p.clipId === clip.id);
    if (playing && ("target" in patch || "fit" in patch || "beats" in patch)) {
      // Già in onda: la modifica si vede subito, senza ricominciare il loop.
      showState.set(launch(stopClip(now, clip.id), map, { ...playing, key: crypto.randomUUID() }, updated.target));
    }
  };

  const remove = async (clip: Clip) => {
    if (!confirm(`Eliminare "${clip.name}" da questo computer?`)) return;
    showState.set(stopClip(showState.get(), clip.id));
    setSelectedId(null);
    await deleteClip(clip.id);
    await refresh();
  };

  const learn = (key: string) => {
    if (!learning) return;
    const wantsNote = "clipId" in learning || learning.control !== "dimmer";
    if (isNote(key) !== wantsNote) return;
    setLearning(null);
    // Un pad fa una cosa sola: si libera da chi l'aveva prima.
    const controls = Object.fromEntries(Object.entries(controlPads.get()).filter(([, pad]) => pad !== key));
    if ("control" in learning) {
      controlPads.set({ ...controls, [learning.control]: key });
      save(...clips.filter((c) => c.pad === key).map((c) => ({ ...c, pad: null })));
    } else {
      controlPads.set(controls);
      const clip = clips.find((c) => c.id === learning.clipId);
      if (!clip) return;
      const previous = clips.filter((c) => c.pad === key && c.bank === clip.bank && c.id !== clip.id);
      save(...previous.map((c) => ({ ...c, pad: null })), { ...clip, pad: key });
    }
  };

  const midi = useMidi((key, value) => {
    if (learning) return learn(key);
    const now = showState.get();
    const control = Object.entries(controlPads.get()).find(([, pad]) => pad === key)?.[0] as ControlName | undefined;
    if (control === "dimmer") showState.set({ ...now, dimmer: value });
    if (control === "blackout") showState.set({ ...now, blackout: !now.blackout });
    if (control === "stop") showState.set(stopAll(now));
    if (control === "tap") tap("panel", performance.now());
    if (control === "previousBank") changeBank(-1);
    if (control === "nextBank") changeBank(1);
    if (control) return;
    const clip = clips.find((c) => c.pad === key && c.bank === banksState.get().current);
    if (clip) toggle(clip.id, clip.target);
  });

  const onPhone = (command: PhoneCommand) => {
    const now = showState.get();
    if (command.k === "blackout") showState.set({ ...now, blackout: command.on });
    if (command.k === "dimmer") showState.set({ ...now, dimmer: command.value });
    if (command.k === "stop") showState.set(stopAll(now));
    if (command.k === "tap") tap("phone", command.at);
    if (command.k === "toggle") {
      const clip = clips.find((c) => c.id === command.id);
      if (clip) toggle(clip.id, clip.target);
    }
  };

  const library = useMemo(
    () => ({ banks: banks.names, clips: clips.map(({ id, name, thumb, bank, slot }) => ({ id, name, thumb, bank, slot })) }),
    [banks.names, clips],
  );
  const phone = usePhoneLink(
    pin,
    library,
    {
      onAir: clips.filter((c) => isOnAir(show, c.id)).map((c) => c.id),
      blackout: show.blackout,
      dimmer: show.dimmer,
      bpm: tempo.bpm,
    },
    onPhone,
  );

  const area = usedArea(map);
  const selected = clips.find((c) => c.id === selectedId) ?? null;
  const startLearning = (next: Learning) => {
    if (midi.status !== "on") midi.connect();
    setLearning(next);
  };
  const pick = (slot: number) => {
    pickSlot.current = slot;
    picker.current?.click();
  };

  return (
    <main className="flex h-dvh min-h-[46rem] min-w-[68rem] flex-col gap-3 p-4">
      <header className="flex items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Regia Gelsi</h1>
        {importing > 0 && <span role="status" className="mr-2 text-sm text-neutral-400">Caricamento, ne mancano {importing}</span>}
        <button className="btn py-2 text-sm" onClick={() => setDialog("map")}>Mappa schermi</button>
        <button className="btn py-2 text-sm" onClick={() => setDialog("pads")}>
          {midi.status === "on" && midi.devices.length ? `Pad: ${midi.devices[0]}` : "Pad"}
        </button>
        <button className="btn py-2 text-sm" onClick={() => setDialog("phone")}>
          {phone.status === "on" ? `Telefono: ${phone.phones ? "collegato" : "pronto"}` : "Telefono"}
        </button>
        <button className="btn py-2 text-sm" onClick={() => pick(0)}>Aggiungi file</button>
        <button
          className={`btn py-2 text-sm ${outputOpen && outputFull ? "text-green-400" : "btn-primary"}`}
          onClick={async () => {
            if (outputOpen && goFullscreen()) return;
            const problem = await openOutput();
            setMessages(problem ? [problem] : []);
          }}
        >
          {!outputOpen ? "Apri sui ledwall" : outputFull ? "Uscita aperta" : "Metti a schermo intero"}
        </button>
      </header>

      {wrongHost && (
        <p className="rounded-lg border border-amber-700 px-4 py-2 text-sm text-amber-200">
          Questo è un indirizzo temporaneo: i file caricati qui non li ritrovi nelle prossime versioni. Usa sempre{" "}
          <a className="underline" href={`https://${process.env.STABLE_HOST}`}>{process.env.STABLE_HOST}</a>.
        </p>
      )}
      {outputOpen && !outputFull && (
        <p role="status" className="rounded-lg border border-amber-700 px-4 py-2 text-sm text-amber-200">
          L&apos;uscita non è a schermo intero, quindi le grafiche sono spostate. Premi Metti a schermo intero, oppure clicca
          sulla finestra che si vede nei ledwall.
        </p>
      )}
      {!outputOpen && (show.base || Object.keys(show.screens).length > 0) && (
        <p role="status" className="rounded-lg border border-amber-700 px-4 py-2 text-sm text-amber-200">
          L&apos;uscita è chiusa: quello che vedi è solo l&apos;anteprima. Premi Apri sui ledwall.
        </p>
      )}
      {messages.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-800 px-4 py-2 text-sm text-red-300">
          <ul className="mr-auto">
            {messages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <button className="underline" onClick={() => setMessages([])}>Chiudi</button>
        </div>
      )}

      <div className="flex gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="panel flex flex-1 items-center justify-center p-2">
            <iframe
              src="/output?fit=1"
              title="Anteprima dell'uscita"
              tabIndex={-1}
              className="pointer-events-none max-h-[34vh] w-full bg-black"
              style={{ aspectRatio: `${area.width} / ${area.height}` }}
            />
          </div>
          <Inspector
            clip={selected}
            map={map}
            midi={midi.status}
            learning={!!learning && "clipId" in learning && learning.clipId === selectedId}
            onLearn={() => selected && startLearning(learning ? null : { clipId: selected.id })}
            onChange={(patch) => selected && change(selected, patch)}
            onDelete={() => selected && remove(selected)}
          />
        </div>
        <Master audio={audio} onTap={() => tap("panel", performance.now())} onTest={() => toggle(TEST_PATTERN, WHOLE)} />
      </div>

      <ClipGrid
        clips={clips}
        map={map}
        show={show}
        selectedId={selectedId}
        onToggle={(clip) => toggle(clip.id, clip.target)}
        onSelect={(id) => {
          setSelectedId(id === selectedId ? null : id);
          setLearning(null);
        }}
        onMove={(id: string, to: Place) => save(...move(clips, id, to))}
        onFiles={addFiles}
        onPick={pick}
      />

      <input
        ref={picker}
        type="file"
        multiple
        hidden
        accept="video/*,image/*,.html,.htm"
        onChange={(e) => {
          addFiles([...(e.target.files ?? [])], pickSlot.current);
          e.target.value = "";
        }}
      />

      {dialog === "map" && <MapDialog outputOpen={outputOpen} onClose={() => setDialog(null)} />}
      {dialog === "pads" && (
        <PadsDialog
          status={midi.status}
          devices={midi.devices}
          learning={learning && "control" in learning ? learning.control : null}
          onConnect={midi.connect}
          onLearn={(name) => setLearning(name && { control: name })}
          onClose={() => {
            setDialog(null);
            setLearning(null);
          }}
        />
      )}
      {dialog === "phone" && (
        <PhoneDialog status={phone.status} phones={phone.phones} addresses={phone.addresses} onClose={() => setDialog(null)} />
      )}
    </main>
  );
}

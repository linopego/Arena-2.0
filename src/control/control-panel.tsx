"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { freeSlot, move, type Place } from "@/core/banks";
import { isOnAir, placed, plays } from "@/core/show";
import { addTap, tempoFromTaps } from "@/core/tempo";
import { clearAll, dropClips, refreshClip, sendCue, toggleCue, toggleLive, toggleTest } from "@/lib/actions";
import { deleteClip, fillDurations, importFile, listClips, saveClip, visualClip, type Clip } from "@/lib/clips";
import { withoutGpu } from "@/lib/gpu";
import { goFullscreen, openOutput, useOutputOpen } from "@/lib/output-window";
import { adjustState, banksState, controlPads, cueState, mapState, outputInfo, pinState, placementState, showState, tempoState, type ControlName } from "@/lib/shared-state";
import { useAudioTempo } from "@/lib/use-audio-tempo";
import { useAutoBank } from "@/lib/use-auto-bank";
import { useKeyboard } from "@/lib/use-keyboard";
import { isSlider, useMidi } from "@/lib/use-midi";
import { usePhoneLink, type PhoneCommand } from "@/lib/use-phone-link";
import { AudioDialog } from "./audio-dialog";
import { BackupDialog } from "./backup-dialog";
import { ClipGrid } from "./clip-grid";
import { Inspector } from "./inspector";
import { MapDialog } from "./map-dialog";
import { Master } from "./master";
import { PadsDialog } from "./pads-dialog";
import { PhoneDialog } from "./phone-dialog";
import { Previews } from "./previews";
import { VisualsDialog, type NewVisual } from "./visuals-dialog";

type Learning = { clipId: string } | { control: ControlName } | null;

/** Mouse, pad e tasti agiscono sulla prova quando è attiva. */
const toggle = (clip: Clip) => (cueState.get().on ? toggleCue(clip) : toggleLive(clip));

function changeBank(step: number) {
  const banks = banksState.get();
  const count = banks.names.length;
  banksState.set({ ...banks, current: (banks.current + step + count) % count });
}

export function ControlPanel() {
  const show = showState.use();
  const cue = cueState.use();
  const placement = placementState.use();
  const map = mapState.use();
  const banks = banksState.use();
  const tempo = tempoState.use();
  const pin = pinState.use();
  const outputOpen = useOutputOpen();
  const { full: outputFull, soundBlocked } = outputInfo.use();
  const audio = useAudioTempo();
  useAutoBank(!outputOpen); // altrimenti ci pensa l'uscita

  const [clips, setClips] = useState<Clip[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [learning, setLearning] = useState<Learning>(null);
  const [dialog, setDialog] = useState<"map" | "pads" | "phone" | "backup" | "visuals" | "audio" | null>(null);
  const [messages, setMessages] = useState<string[]>([]);
  const [importing, setImporting] = useState(0);
  const [wrongHost, setWrongHost] = useState(false);
  const [slow, setSlow] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const pickSlot = useRef(0);
  const taps = useRef<Record<"panel" | "phone", number[]>>({ panel: [], phone: [] });

  const refresh = useCallback(
    () => listClips().then(setClips, () => setMessages(["Impossibile leggere i file salvati in questo browser."])),
    [],
  );

  useEffect(() => {
    refresh();
    listClips()
      .then(fillDurations)
      .then((changed) => (changed ? refresh() : undefined))
      .catch(() => {});
    setSlow(withoutGpu());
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

  const addVisuals = async (visuals: NewVisual[], newBank: boolean) => {
    const banks = banksState.get();
    const bank = newBank ? banks.names.length : banks.current;
    for (const visual of visuals) {
      const slot = freeSlot(await listClips(), bank);
      await saveClip(visualClip(visual, { bank, slot }));
    }
    if (newBank) banksState.set({ names: [...banks.names, "Visual"], current: bank });
    await refresh();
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
    audio.setManual(true); // chi batte a mano ha la precedenza sull'ascolto
    taps.current[source] = addTap(taps.current[source], at);
    tempoState.set(tempoFromTaps(taps.current[source], tempoState.get(), Date.now()));
  };

  const change = async (clip: Clip, patch: Partial<Clip>) => {
    const updated = { ...clip, ...patch };
    await save(updated);
    // La posizione scelta per un loop resta anche per i successivi.
    if (patch.target && !clip.over && !placement.own) placementState.set({ target: patch.target, own: false });
    if (["target", "over", "spread", "sound", "fit", "beats", "follow", "colors"].some((name) => name in patch)) {
      refreshClip(updated, "target" in patch || "over" in patch);
    }
  };

  const remove = async (clip: Clip) => {
    if (!confirm(`Eliminare "${clip.name}" da questo computer?`)) return;
    dropClips((id) => id === clip.id);
    setSelectedId(null);
    const { [clip.id]: _, ...others } = adjustState.get();
    adjustState.set(others);
    await deleteClip(clip.id);
    await refresh();
  };

  const learn = (key: string) => {
    if (!learning) return;
    const wantsSlider = "control" in learning && learning.control === "dimmer";
    if (isSlider(key) !== wantsSlider) return;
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

  /** Pad, cursori e tasti passano tutti da qui. Restituisce true se l'ingresso è assegnato a qualcosa. */
  const onInput = (key: string, value: number): boolean => {
    if (learning) {
      learn(key);
      return true;
    }
    const now = showState.get();
    const control = Object.entries(controlPads.get()).find(([, pad]) => pad === key)?.[0] as ControlName | undefined;
    if (control === "dimmer") showState.set({ ...now, dimmer: value });
    if (control === "blackout") showState.set({ ...now, blackout: !now.blackout });
    if (control === "stop") clearAll();
    if (control === "tap") tap("panel", performance.now());
    if (control === "send") sendCue();
    if (control === "previousBank") changeBank(-1);
    if (control === "nextBank") changeBank(1);
    if (control) return true;
    const clip = clips.find((c) => c.pad === key && c.bank === banksState.get().current);
    if (clip) toggle(clip);
    return !!clip;
  };
  const midi = useMidi(onInput);
  // Con una finestra di dialogo aperta i tasti servono solo ad assegnare.
  useKeyboard((key) => (dialog && !learning ? false : onInput(key, 1)));

  const onPhone = (command: PhoneCommand) => {
    const now = showState.get();
    if (command.k === "blackout") showState.set({ ...now, blackout: command.on });
    if (command.k === "dimmer") showState.set({ ...now, dimmer: command.value });
    if (command.k === "stop") clearAll();
    if (command.k === "tap") tap("phone", command.at);
    if (command.k === "toggle") {
      const clip = clips.find((c) => c.id === command.id);
      if (clip) toggleLive(clip); // chi è in sala col telefono vuole vedere subito il risultato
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

  const selected = clips.find((c) => c.id === selectedId) ?? null;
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
        <button className="btn py-2 text-sm" onClick={() => setDialog("audio")}>Audio</button>
        <button className="btn py-2 text-sm" onClick={() => setDialog("pads")}>
          {midi.status === "on" && midi.devices.length ? `Pad: ${midi.devices[0]}` : "Pad e tasti"}
        </button>
        <button className="btn py-2 text-sm" onClick={() => setDialog("visuals")}>Visual</button>
        <button className="btn py-2 text-sm" onClick={() => setDialog("phone")}>
          {phone.status === "on" ? `Telefono: ${phone.phones ? "collegato" : "pronto"}` : "Telefono"}
        </button>
        <button className="btn py-2 text-sm" onClick={() => setDialog("backup")}>Copia di sicurezza</button>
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
      {slow && (
        <p role="alert" className="rounded-lg border border-red-700 px-4 py-2 text-sm text-red-200">
          Chrome non sta usando la scheda grafica, quindi i video scattano. Apri chrome://settings/system, accendi
          l&apos;accelerazione grafica (o hardware) e premi Riavvia.
        </p>
      )}
      {outputOpen && !outputFull && (
        <p role="status" className="rounded-lg border border-amber-700 px-4 py-2 text-sm text-amber-200">
          L&apos;uscita non è a schermo intero, quindi le grafiche sono spostate. Premi Metti a schermo intero, oppure clicca
          sulla finestra che si vede nei ledwall.
        </p>
      )}
      {outputOpen && soundBlocked && (
        <p role="alert" className="rounded-lg border border-red-700 px-4 py-2 text-sm text-red-200">
          Chrome sta bloccando l&apos;audio: sposta il mouse sui ledwall e fai un clic, una volta sola.
        </p>
      )}
      {!outputOpen && plays(show).length > 0 && (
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
          <Previews map={map} />
          <Inspector
            clip={selected}
            target={selected ? placed(placement, selected) : ""}
            map={map}
            learning={!!learning && "clipId" in learning && learning.clipId === selectedId}
            onLearn={() => selected && setLearning(learning ? null : { clipId: selected.id })}
            onChange={(patch) => selected && change(selected, patch)}
            onDelete={() => selected && remove(selected)}
            onLightened={async (clip) => {
              await refresh();
              refreshClip(clip, false); // se è in onda continua da dov'era, con il file nuovo
            }}
          />
        </div>
        <Master audio={audio} onTap={() => tap("panel", performance.now())} onTest={toggleTest} />
      </div>

      <ClipGrid
        clips={clips}
        map={map}
        show={show}
        cue={cue.show}
        selectedId={selectedId}
        onToggle={toggle}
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
      {dialog === "audio" && (
        <AudioDialog onAir={clips.filter((c) => isOnAir(show, c.id))} outputOpen={outputOpen} onClose={() => setDialog(null)} />
      )}
      {dialog === "visuals" && <VisualsDialog onAdd={addVisuals} onClose={() => setDialog(null)} />}
      {dialog === "backup" && <BackupDialog count={clips.length} onRestored={refresh} onClose={() => setDialog(null)} />}
      {dialog === "phone" && (
        <PhoneDialog status={phone.status} phones={phone.phones} addresses={phone.addresses} onClose={() => setDialog(null)} />
      )}
    </main>
  );
}

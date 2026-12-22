"use client";

import { CONTROL_NAMES, controlPads, type ControlName } from "@/lib/shared-state";
import { padLabel, type MidiStatus } from "@/lib/use-midi";
import { Dialog } from "./dialog";

const PROBLEMS: Partial<Record<MidiStatus, string>> = {
  denied: "Chrome non può usare il controller. Consenti i dispositivi MIDI per questo sito e, se GrandVJ è aperto, chiudilo.",
  unsupported: "Questo browser non legge i controller MIDI: usa Chrome.",
};

export function PadsDialog(props: {
  status: MidiStatus;
  devices: string[];
  learning: ControlName | null;
  onConnect: () => void;
  onLearn: (name: ControlName | null) => void;
  onClose: () => void;
}) {
  const { status, devices, learning, onConnect, onLearn, onClose } = props;
  const pads = controlPads.use();

  return (
    <Dialog title="Pad e tasti" onClose={onClose}>
      {status === "on" ? (
        <p>{devices.length ? `Collegato: ${devices.join(", ")}` : "Nessun controller trovato: collega il Panda MINI via USB."}</p>
      ) : (
        <>
          {PROBLEMS[status] && <p role="alert" className="mb-3 text-red-300">{PROBLEMS[status]}</p>}
          <button className="btn btn-primary" onClick={onConnect}>Collega il controller</button>
        </>
      )}

      <p className="mt-5 text-sm text-neutral-400">
        Per dare un pad o un tasto del computer a una grafica, premi la sua matita e poi Assegna pad o tasto. Lo stesso
        può lanciare una grafica diversa in ogni bank. Qui assegni i comandi generali.
      </p>
      <ul className="mt-3 divide-y divide-neutral-800">
        {(Object.keys(CONTROL_NAMES) as ControlName[]).map((name) => {
          const pad = pads[name];
          return (
            <li key={name} className="flex items-center gap-3 py-2">
              <span className="mr-auto">{CONTROL_NAMES[name]}</span>
              {pad && learning !== name && (
                <>
                  <span className="text-sm text-neutral-400">{padLabel(pad)}</span>
                  <button
                    className="px-2 text-sm text-neutral-400 hover:text-white"
                    onClick={() => controlPads.set({ ...pads, [name]: undefined })}
                  >
                    Togli
                  </button>
                </>
              )}
              <button className="btn" disabled={name === "dimmer" && status !== "on"} onClick={() => onLearn(learning === name ? null : name)}>
                {learning === name ? (name === "dimmer" ? "Muovi un cursore" : "Premi un pad o un tasto") : "Assegna"}
              </button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

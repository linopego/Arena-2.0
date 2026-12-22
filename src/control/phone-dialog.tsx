"use client";

import { useState } from "react";
import { pinState } from "@/lib/shared-state";
import type { PhoneStatus } from "@/lib/use-phone-link";
import { Dialog } from "./dialog";

export function PhoneDialog({ status, phones, addresses, onClose }: {
  status: PhoneStatus;
  phones: number;
  addresses: string[];
  onClose: () => void;
}) {
  const pin = pinState.use();
  const [draft, setDraft] = useState(pin);

  return (
    <Dialog title="Telecomando dal telefono" onClose={onClose}>
      {status === "on" ? (
        <>
          <p>Sul telefono, collegato allo stesso Wi-Fi, apri questo indirizzo ed entra con il PIN:</p>
          <ul className="my-4 text-2xl font-semibold tabular-nums">
            {addresses.map((a) => (
              <li key={a}>{a.replace("http://", "")}</li>
            ))}
          </ul>
          <p className="text-neutral-400">
            PIN {pin}. {phones === 1 ? "1 telefono collegato." : `${phones} telefoni collegati.`}
          </p>
          {addresses.length > 1 && (
            <p className="mt-2 text-sm text-neutral-400">Il PC è su più reti: se il primo indirizzo non si apre, prova gli altri.</p>
          )}
        </>
      ) : (
        <>
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              Sul PC regia installa <a className="underline" href="https://nodejs.org">Node.js</a>, solo la prima volta.
            </li>
            <li>
              Scarica nella stessa cartella <a className="underline" href="/telecomando.mjs" download>telecomando.mjs</a> e{" "}
              <a className="underline" href="/telecomando.bat" download>telecomando.bat</a>.
            </li>
            <li>
              Fai doppio clic su telecomando.bat. Se Windows lo chiede, consenti l&apos;accesso alle <b>reti private</b>.
            </li>
            <li>Scrivi qui il PIN che compare in quella finestra. Se Chrome lo chiede, consenti l&apos;accesso alla rete locale.</li>
          </ol>
          <form
            className="mt-4 flex gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              pinState.set(draft.trim());
            }}
          >
            <input aria-label="PIN" inputMode="numeric" className="field max-w-40 text-lg" value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button className="btn btn-primary">Collega</button>
          </form>
          <p role="status" className="mt-3 text-sm text-neutral-400">
            {status === "wrong-pin" && "PIN sbagliato: controlla la finestra del telecomando."}
            {status === "searching" && "Cerco il telecomando su questo PC. Controlla che la sua finestra sia aperta."}
          </p>
        </>
      )}
    </Dialog>
  );
}

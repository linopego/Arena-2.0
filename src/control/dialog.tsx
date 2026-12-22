"use client";

import { useEffect, useRef } from "react";

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className="m-auto w-full max-w-2xl rounded-xl border border-neutral-700 bg-neutral-900 p-6 text-neutral-100 backdrop:bg-black/70"
    >
      <div className="mb-4 flex items-center">
        <h2 className="mr-auto text-xl font-semibold">{title}</h2>
        <button className="btn" onClick={onClose}>Chiudi</button>
      </div>
      {children}
    </dialog>
  );
}

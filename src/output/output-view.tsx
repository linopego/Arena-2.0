"use client";

import { useEffect, useRef, useState } from "react";
import { mapState, showState } from "@/lib/shared-state";
import { Stage } from "./stage";

/** Finché l'uscita è aperta tiene questo lock: il pannello lo usa per sapere se c'è. */
export const OUTPUT_LOCK = "regia-output";

const isPreview = () => new URLSearchParams(location.search).get("fit") === "1";

export function OutputView() {
  const host = useRef<HTMLDivElement>(null);
  const map = mapState.use();
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const stage = new Stage(host.current!, map, isPreview());
    const apply = () => stage.apply(showState.get());
    apply();
    const unsubscribe = showState.subscribe(apply);
    return () => {
      unsubscribe();
      stage.destroy();
    };
  }, [map]);

  useEffect(() => {
    if (isPreview()) return;
    const abort = new AbortController();
    const { signal } = abort;

    navigator.locks
      ?.request(OUTPUT_LOCK, { signal }, () => new Promise<void>((r) => signal.addEventListener("abort", () => r())))
      .catch(() => {});

    // Impedisce al monitor di spegnersi. Il browser lo rilascia se la pagina viene nascosta.
    const keepAwake = () => {
      if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").catch(() => {});
    };
    keepAwake();
    document.addEventListener("visibilitychange", keepAwake, { signal });

    let timer = 0;
    const showHint = () => {
      setHint(!document.fullscreenElement);
      clearTimeout(timer);
      timer = window.setTimeout(() => setHint(false), 4000);
    };
    showHint();
    window.addEventListener("mousemove", showHint, { signal });
    window.addEventListener(
      "click",
      () => {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
        setHint(false);
      },
      { signal },
    );
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className={`fixed inset-0 overflow-hidden bg-black ${hint ? "" : "cursor-none"}`}>
      <div ref={host} />
      {hint && (
        <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded bg-neutral-900 px-4 py-2 text-neutral-300">
          Clicca per lo schermo intero
        </p>
      )}
    </div>
  );
}

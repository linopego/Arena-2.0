"use client";

import { useEffect, useRef, useState } from "react";
import { FULLSCREEN_MESSAGE, OUTPUT_LOCK } from "@/lib/output-window";
import { mapState, measureState, outputInfo, showState } from "@/lib/shared-state";
import { MeasureGrid } from "./measure-grid";
import { Stage } from "./stage";

const isPreview = () => new URLSearchParams(location.search).get("fit") === "1";

export function OutputView() {
  const host = useRef<HTMLDivElement>(null);
  const map = mapState.use();
  const measuring = measureState.use();
  const [preview, setPreview] = useState(true);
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
    setPreview(false);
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

    // Vale anche se lo schermo intero viene da F11 o dall'avvio in modalità kiosk.
    const isFull = () =>
      !!document.fullscreenElement || (window.innerWidth >= screen.width && window.innerHeight >= screen.height);
    const report = () =>
      outputInfo.set({
        width: Math.round(window.innerWidth * window.devicePixelRatio),
        height: Math.round(window.innerHeight * window.devicePixelRatio),
        full: isFull(),
      });
    report();
    window.addEventListener("resize", report, { signal });
    document.addEventListener("fullscreenchange", report, { signal });

    const goFull = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      setHint(false);
    };
    window.addEventListener(
      "message",
      (e) => {
        if (e.origin === location.origin && e.data === FULLSCREEN_MESSAGE) goFull();
      },
      { signal },
    );

    let timer = 0;
    const showHint = () => {
      setHint(!isFull());
      clearTimeout(timer);
      timer = window.setTimeout(() => setHint(false), 4000);
    };
    showHint();
    window.addEventListener("mousemove", showHint, { signal });
    window.addEventListener("click", goFull, { signal });
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className={`fixed inset-0 overflow-hidden bg-black ${hint ? "" : "cursor-none"}`}>
      <div ref={host} />
      {measuring && !preview && <MeasureGrid width={map.width} height={map.height} />}
      {hint && (
        <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded bg-neutral-900 px-4 py-2 text-neutral-300">
          Clicca per lo schermo intero
        </p>
      )}
    </div>
  );
}

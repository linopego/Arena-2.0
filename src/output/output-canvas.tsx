"use client";

import { Application } from "pixi.js";
import { useEffect, useRef } from "react";
import type { ScreenMap } from "@/core/map";
import { createTestPattern } from "./test-pattern";

/**
 * Disegna la mappa a grandezza reale: 1 pixel del canvas = 1 pixel dell'uscita.
 * Con `fit` la riduce alla larghezza della finestra, per guardarla da un altro dispositivo.
 */
export function OutputCanvas({ map, fit }: { map: ScreenMap; fit: boolean }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const app = new Application();
    let disposed = false;

    const resize = () => {
      // Annulla lo zoom di Windows, che altrimenti ingrandirebbe l'uscita.
      const width = fit
        ? Math.min(window.innerWidth, (window.innerHeight * map.width) / map.height)
        : map.width / window.devicePixelRatio;
      app.canvas.style.width = `${width}px`;
      app.canvas.style.height = `${(width * map.height) / map.width}px`;
    };

    const ready = app
      .init({
        width: map.width,
        height: map.height,
        background: 0x000000,
        resolution: 1,
        antialias: true,
        preference: "webgl",
        powerPreference: "high-performance",
      })
      .then(() => {
        if (disposed) return;
        host.current?.appendChild(app.canvas);
        app.canvas.style.display = "block";
        resize();
        window.addEventListener("resize", resize);

        const pattern = createTestPattern(map);
        app.stage.addChild(pattern.view);

        let frames = 0;
        let fps = 0;
        let since = performance.now();
        app.ticker.add(() => {
          const now = performance.now();
          frames++;
          if (now - since >= 1000) {
            fps = Math.round((frames * 1000) / (now - since));
            frames = 0;
            since = now;
          }
          pattern.update(Date.now() / 1000, fps);
        });
      });

    ready.catch((error) => console.error("Avvio dell'uscita non riuscito", error));

    return () => {
      disposed = true;
      window.removeEventListener("resize", resize);
      ready.then(() => app.destroy(true, { children: true })).catch(() => {});
    };
  }, [map, fit]);

  return <div ref={host} className={`fixed inset-0 overflow-hidden bg-black ${fit ? "" : "cursor-none"}`} />;
}

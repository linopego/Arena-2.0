"use client";

import { useEffect, useRef } from "react";

const CELL_W = 128;
const CELL_H = 64;
const TICK = 16;
const COLORS = ["#7f1d1d", "#14532d", "#1e3a8a", "#713f12", "#581c87", "#164e63"];

/**
 * Copre tutto il monitor con le coordinate in pixel. Fotografando i ledwall si legge
 * quale parte dell'uscita mostra davvero ciascuno, anche se il processore la ridimensiona.
 */
export function MeasureGrid() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const draw = () => {
      const canvas = ref.current!;
      const ratio = window.devicePixelRatio;
      const width = (canvas.width = Math.round(window.innerWidth * ratio));
      const height = (canvas.height = Math.round(window.innerHeight * ratio));
      const c = canvas.getContext("2d")!;
      c.textBaseline = "top";
      c.font = "bold 26px Arial, sans-serif";
      for (let y = 0; y < height; y += CELL_H) {
        for (let x = 0; x < width; x += CELL_W) {
          c.fillStyle = COLORS[(x / CELL_W + (y / CELL_H) * 2) % COLORS.length];
          c.fillRect(x, y, CELL_W, CELL_H);
          c.fillStyle = "#fff";
          c.fillRect(x, y, CELL_W, 1);
          c.fillRect(x, y, 1, CELL_H);
          for (let t = TICK; t < CELL_W; t += TICK) c.fillRect(x + t, y, 1, 6);
          for (let t = TICK; t < CELL_H; t += TICK) c.fillRect(x, y + t, 6, 1);
          c.fillText(`x ${x}`, x + 12, y + 8);
          c.fillText(`y ${y}`, x + 12, y + 35);
        }
      }
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, []);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

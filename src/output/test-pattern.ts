import { Container, Graphics, Text } from "pixi.js";
import type { Screen, ScreenMap } from "@/core/map";

const COLORS = [0xff4d4d, 0x3ddc84, 0x4da3ff, 0xffc24d, 0xc77dff, 0x4de1e1];
const GRID = 64;
const BORDER = 2;
const SWEEP_SPEED = 240; // px al secondo

type Pattern = { view: Container; update: (seconds: number, fps: number) => void };

function screenPattern(screen: Screen, color: number): Pattern {
  const { width: w, height: h } = screen;
  const view = new Container({ x: screen.x, y: screen.y });

  // Nulla può uscire dai bordi dello schermo: fuori resta nero pieno.
  const mask = new Graphics().rect(0, 0, w, h).fill(0xffffff);
  view.addChild(mask);
  view.mask = mask;

  const grid = new Graphics().rect(0, 0, w, h).fill(0x0b0d12);
  for (let x = GRID; x < w; x += GRID) grid.rect(x, 0, 1, h).fill({ color, alpha: 0.25 });
  for (let y = GRID; y < h; y += GRID) grid.rect(0, y, w, 1).fill({ color, alpha: 0.25 });
  grid.moveTo(0, 0).lineTo(w, h).moveTo(w, 0).lineTo(0, h).stroke({ color, alpha: 0.25, width: 1 });

  const sweep = new Graphics().rect(0, 0, 4, h).fill({ color, alpha: 0.8 });

  const title = new Text({
    text: screen.name,
    style: { fontFamily: "Arial, sans-serif", fontWeight: "bold", fontSize: Math.round(h * 0.32), fill: color },
  });
  title.anchor.set(0.5);
  title.scale.set(Math.min(1, (w * 0.9) / title.width));
  title.position.set(Math.round(w / 2), Math.round(h * 0.42));

  const details = `${w}×${h}  x ${screen.x}  y ${screen.y}`;
  const info = new Text({
    text: details,
    style: { fontFamily: "Arial, sans-serif", fontSize: Math.max(12, Math.round(h * 0.09)), fill: 0xb8bcc8 },
  });
  info.anchor.set(0.5);
  info.position.set(Math.round(w / 2), Math.round(h * 0.72));

  // Il bordo sta sui pixel più esterni: se un lato non si vede, la mappa è fuori posto.
  const border = new Graphics()
    .rect(0, 0, w, BORDER)
    .rect(0, h - BORDER, w, BORDER)
    .rect(0, 0, BORDER, h)
    .rect(w - BORDER, 0, BORDER, h)
    .fill(color);

  view.addChild(grid, sweep, title, info, border);

  return {
    view,
    update(seconds, fps) {
      sweep.x = (seconds * SWEEP_SPEED) % w;
      const text = `${details}  ${fps} fps`;
      if (info.text !== text) info.text = text;
    },
  };
}

export function createTestPattern(map: ScreenMap): Pattern {
  const view = new Container();
  const patterns = map.screens.map((s, i) => screenPattern(s, COLORS[i % COLORS.length]));
  for (const p of patterns) view.addChild(p.view);
  return { view, update: (seconds, fps) => patterns.forEach((p) => p.update(seconds, fps)) };
}

import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseMap, type MapResult } from "./map";

/** Rilegge il file ogni volta: per cambiare mappa basta salvarlo e ricaricare la pagina. */
export async function loadMap(): Promise<MapResult> {
  try {
    const text = await readFile(path.join(process.cwd(), "config", "mappa.json"), "utf8");
    // Alcuni editor Windows aggiungono un BOM che JSON.parse non accetta.
    return parseMap(JSON.parse(text.replace(/^\uFEFF/, "")));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, errors: [`config/mappa.json non leggibile: ${detail}`] };
  }
}

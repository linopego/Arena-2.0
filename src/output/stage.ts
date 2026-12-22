import { usedArea, type Area, type ScreenMap } from "@/core/map";
import { TEST_PATTERN, type Deck, type Play, type Show } from "@/core/show";
import { loopRate } from "@/core/tempo";
import { getClip, type Clip } from "@/lib/clips";
import { tempoState } from "@/lib/shared-state";

const COLORS = ["#ff4d4d", "#3ddc84", "#4da3ff", "#ffc24d", "#c77dff", "#4de1e1"];

function box(x: number, y: number, width: number, height: number): HTMLDivElement {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;overflow:hidden;left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
  return el;
}

function testPattern(map: ScreenMap): HTMLElement {
  const root = box(0, 0, map.width, map.height);
  map.screens.forEach((s, i) => {
    const el = box(s.x, s.y, s.width, s.height);
    el.className = "test-screen";
    el.style.color = COLORS[i % COLORS.length];
    const sweep = document.createElement("i");
    sweep.animate([{ transform: "translateX(0)" }, { transform: `translateX(${s.width}px)` }], {
      duration: s.width * 4,
      iterations: Infinity,
    });
    const name = document.createElement("b");
    name.textContent = s.name;
    name.style.fontSize = `${Math.min(s.height * 0.32, (s.width * 1.3) / s.name.length)}px`;
    const info = document.createElement("span");
    info.textContent = `${s.width}×${s.height}  x ${s.x}  y ${s.y}`;
    info.style.fontSize = `${Math.max(12, s.height * 0.09)}px`;
    el.append(sweep, name, info);
    root.append(el);
  });
  return root;
}

type Media = { el: HTMLElement; ready: Promise<unknown>; start?: () => Promise<void>; release: () => void };

const waitUntil = (at: number) => new Promise((r) => setTimeout(r, Math.max(0, at - Date.now())));

const SYNC_EVERY = 100; // ms

const loaded = (el: HTMLElement, name: string) =>
  new Promise((resolve, reject) => {
    el.addEventListener(name, resolve, { once: true });
    el.addEventListener("error", () => reject(new Error("File non riproducibile")), { once: true });
  });

function createMedia(clip: Clip, play: Play): Media {
  const style = `display:block;border:0;width:100%;height:100%;object-fit:${play.canvas ? "fill" : clip.fit}`;

  if (clip.kind === "html") {
    const el = document.createElement("iframe");
    el.setAttribute("sandbox", "allow-scripts");
    el.style.cssText = style;
    // Senza questo il browser mette un fondo bianco dietro la pagina e copre il loop sotto.
    if (clip.over) el.style.colorScheme = "normal";
    const ready = clip.blob.text().then((html) => {
      const done = loaded(el, "load");
      el.srcdoc = html;
      return done;
    });
    // Le animazioni possono seguire il tempo ascoltando questo messaggio.
    const sendTempo = () => el.contentWindow?.postMessage({ type: "regia:tempo", ...tempoState.get() }, "*");
    el.addEventListener("load", sendTempo);
    return { el, ready, release: tempoState.subscribe(sendTempo) };
  }

  const url = URL.createObjectURL(clip.blob);
  if (clip.kind === "image") {
    const el = document.createElement("img");
    el.style.cssText = style;
    const ready = loaded(el, "load");
    el.src = url;
    return { el, ready, release: () => URL.revokeObjectURL(url) };
  }

  const el = document.createElement("video");
  el.style.cssText = style;
  el.muted = el.loop = el.playsInline = true;
  const synced = () => clip.beats > 0 && Number.isFinite(el.duration);
  const followTempo = () => {
    el.playbackRate = loopRate(tempoState.get(), clip.beats, el.duration, el.currentTime, Date.now());
  };
  let timer = 0;
  const ready = loaded(el, "loadeddata");
  const start = () => {
    // Dopo una ricarica il loop riprende dal punto in cui sarebbe arrivato.
    const elapsed = (Date.now() - play.startedAt) / 1000;
    if (elapsed > 3 && Number.isFinite(el.duration)) el.currentTime = elapsed % el.duration;
    if (synced()) {
      followTempo();
      timer = window.setInterval(followTempo, SYNC_EVERY);
    }
    return el.play();
  };
  el.src = url;
  return {
    el,
    ready,
    start,
    release() {
      clearInterval(timer);
      el.pause();
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
    },
  };
}

/** Una zona dell'uscita: tiene il contenuto in onda e dissolve verso il successivo. */
class Region {
  readonly el: HTMLDivElement;
  private map: ScreenMap;
  private area: Area;
  /** Parte della zona riempita dai contenuti, quando non è tutta. */
  private frame: Area;
  /** Livello dei loghi: senza fondo nero. */
  private clear: boolean;
  private wanted: string | null = null;
  /** Contenuto davvero visibile: diverso da `wanted` finché si carica o si aspetta il battito. */
  private shown: string | null = null;
  private leaving = 0;
  private releases = new Map<Element, () => void>();

  constructor(map: ScreenMap, area: Area, clear: boolean, frame: Area = { ...area, x: 0, y: 0 }) {
    this.map = map;
    this.area = area;
    this.frame = frame;
    this.clear = clear;
    this.el = box(area.x, area.y, area.width, area.height);
  }

  show(play: Play | null, fadeMs: number, at: number) {
    const key = play?.key ?? null;
    if (key === this.wanted) return;
    this.wanted = key;
    clearTimeout(this.leaving);
    if (key === this.shown) return; // annullato un cambio non ancora partito
    if (play) this.enter(play, fadeMs).catch((error) => console.error("Contenuto non mostrato", error));
    else if (at > Date.now()) this.leaving = window.setTimeout(() => this.leave(fadeMs), at - Date.now());
    else this.leave(fadeMs);
  }

  private async enter(play: Play, fadeMs: number) {
    const layer = box(0, 0, this.area.width, this.area.height);
    if (!this.clear) layer.style.background = "#000";
    layer.style.opacity = "0";
    // Va nel documento prima di caricare: un iframe staccato non parte.
    this.el.append(layer);

    let start: Media["start"];
    try {
      if (play.clipId === TEST_PATTERN) {
        layer.append(testPattern(this.map));
      } else {
        const clip = await getClip(play.clipId);
        if (!clip) throw new Error("File non presente su questo computer");
        const media = createMedia(clip, play);
        this.releases.set(layer, media.release);
        const { x, y, width, height } = play.canvas ? { ...this.area, x: 0, y: 0 } : this.frame;
        const holder = box(x, y, width, height);
        holder.append(media.el);
        layer.append(holder);
        await media.ready;
        start = media.start;
      }
    } catch (error) {
      this.remove(layer); // resta in onda quello che c'era
      throw error;
    }

    await waitUntil(play.startedAt);
    // Nel frattempo è stato lanciato altro.
    if (this.wanted !== play.key) return this.remove(layer);
    this.shown = play.key;
    // Su un video il primo fotogramma è già pronto: se non parte resta comunque quello.
    start?.().catch((error) => console.error("Video non avviato", error));

    // Un livello trasparente non copre quello di prima, che quindi esce da solo.
    if (this.clear) this.fadeOut(fadeMs, layer);
    await layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fadeMs, fill: "forwards" }).finished;
    while (layer.previousElementSibling) this.remove(layer.previousElementSibling);
  }

  private leave(fadeMs: number) {
    this.shown = null;
    this.fadeOut(fadeMs);
  }

  private fadeOut(fadeMs: number, before: Element | null = null) {
    const layers = [...this.el.children];
    for (const layer of before ? layers.slice(0, layers.indexOf(before)) : layers) {
      const opacity = getComputedStyle(layer).opacity;
      layer
        .animate([{ opacity }, { opacity: 0 }], { duration: fadeMs, fill: "forwards" })
        .finished.then(() => this.remove(layer), () => {});
    }
  }

  private remove(layer: Element) {
    this.releases.get(layer)?.();
    this.releases.delete(layer);
    layer.remove();
  }

  destroy() {
    this.wanted = null;
    clearTimeout(this.leaving);
    [...this.el.children].forEach((layer) => this.remove(layer));
  }
}

/** Un livello completo: una zona su tutta l'uscita e, sopra, una per ogni schermo. */
class Layer {
  readonly els: HTMLElement[];
  private base: Region;
  private screens: Map<string, Region>;

  constructor(map: ScreenMap, clear: boolean) {
    this.base = new Region(map, { x: 0, y: 0, width: map.width, height: map.height }, clear, usedArea(map));
    // Nero pieno fuori dagli schermi, qualunque cosa contenga il file.
    const path = map.screens.map((s) => `M${s.x} ${s.y}h${s.width}v${s.height}h${-s.width}z`).join("");
    this.base.el.style.clipPath = `path("${path}")`;
    this.screens = new Map(map.screens.map((s) => [s.name, new Region(map, s, clear)]));
    this.els = [this.base, ...this.screens.values()].map((r) => r.el);
  }

  apply(deck: Deck, fadeMs: number, at: number) {
    this.base.show(deck.base, fadeMs, at);
    for (const [name, region] of this.screens) region.show(deck.screens[name] ?? null, fadeMs, at);
  }

  destroy() {
    this.base.destroy();
    this.screens.forEach((r) => r.destroy());
  }
}

export class Stage {
  private map: ScreenMap;
  private fit: boolean;
  private root: HTMLDivElement;
  private main: Layer;
  private over: Layer;
  private shade: HTMLDivElement;

  constructor(host: HTMLElement, map: ScreenMap, fit: boolean) {
    this.map = map;
    this.fit = fit;
    this.root = box(0, 0, map.width, map.height);
    this.root.style.transformOrigin = "0 0";

    this.main = new Layer(map, false);
    this.over = new Layer(map, true);

    this.shade = box(0, 0, map.width, map.height);
    this.shade.style.background = "#000";

    this.root.append(...this.main.els, ...this.over.els, this.shade);
    host.append(this.root);
    this.resize();
    window.addEventListener("resize", this.resize);
  }

  /**
   * La mappa è in pixel LED. Il canvas si stende su tutto il monitor, anche deformandosi:
   * è l'opposto di ciò che fa il processore, quindi sui ledwall le proporzioni tornano giuste.
   */
  private resize = () => {
    const { innerWidth, innerHeight } = window;
    if (this.fit) {
      const area = usedArea(this.map);
      const scale = Math.min(innerWidth / area.width, innerHeight / area.height);
      this.root.style.transform = `scale(${scale}) translate(${-area.x}px, ${-area.y}px)`;
    } else {
      this.root.style.transform = `scale(${innerWidth / this.map.width}, ${innerHeight / this.map.height})`;
    }
  };

  apply(show: Show) {
    this.main.apply(show, show.fadeMs, show.at);
    this.over.apply(show.over, show.fadeMs, show.at);
    this.shade.style.transition = show.blackout ? "opacity 200ms" : "opacity 100ms";
    this.shade.style.opacity = String(show.blackout ? 1 : 1 - show.dimmer);
  }

  destroy() {
    window.removeEventListener("resize", this.resize);
    this.main.destroy();
    this.over.destroy();
    this.root.remove();
  }
}

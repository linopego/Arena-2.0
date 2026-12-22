import { COMMON, adjustFor, mediaRect } from "@/core/adjust";
import { usedArea, type Area, type ScreenMap } from "@/core/map";
import { TEST_PATTERN, targetScreens, type Deck, type Play, type Show } from "@/core/show";
import { loopRate } from "@/core/tempo";
import type { Position } from "@/lib/positions";
import { applyAudioOutput } from "@/lib/audio-output";
import { getClip, type Clip } from "@/lib/clips";
import { adjustState, showState, sinkState, tempoState } from "@/lib/shared-state";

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

type Media = {
  el: HTMLElement;
  ready: Promise<unknown>;
  start?: () => Promise<void>;
  /** Porta l'audio del file a questo livello (0-1) nel tempo della dissolvenza. */
  level?: (value: number, ms: number) => void;
  /** Solo per i video. */
  position?: () => Position;
  release: () => void;
};

/** Volume generale e problemi da segnalare: Chrome che aspetta un clic, uscita audio che non risponde. */
export type Sound = { volume: () => number; blocked: (value: boolean) => void; sinkFailed: (value: boolean) => void };

const FADE_STEP = 40; // ms

const waitUntil = (at: number) => new Promise((r) => setTimeout(r, Math.max(0, at - Date.now())));

const SYNC_EVERY = 100; // ms

const loaded = (el: HTMLElement, name: string) =>
  new Promise((resolve, reject) => {
    el.addEventListener(name, resolve, { once: true });
    el.addEventListener("error", () => reject(new Error("File non riproducibile")), { once: true });
  });

type Size = { width: number; height: number };

/**
 * `size` è lo spazio da riempire, `screen` il ledwall (vuoto se è più di uno), `page` la misura con cui sono fatte le pagine HTML da stirare.
 * `sound` manca nelle anteprime, che sono sempre mute.
 */
function createMedia(clip: Clip, play: Play, size: Size, screen: string, page: Size, sound?: Sound): Media {
  const style = "position:absolute;left:0;top:0;border:0;max-width:none;transform-origin:0 0;object-fit:fill";
  const fit = play.canvas ? "fill" : clip.fit;

  /** Mette l'elemento al suo posto e segue le regolazioni a mano mentre cambiano. */
  const follow = (el: HTMLElement) => {
    const apply = () => {
      const rect = mediaRect(size, clip, fit, adjustFor(adjustState.get(), clip.id, screen));
      // Una pagina si ridisporrebbe cambiando misura: la si apre a misura fissa e si stira il risultato.
      const box = clip.kind !== "html" ? rect : clip.fit === "fill" && !play.canvas ? page : size;
      el.style.width = `${box.width}px`;
      el.style.height = `${box.height}px`;
      el.style.transform = `translate(${rect.x}px, ${rect.y}px) scale(${rect.width / box.width}, ${rect.height / box.height})`;
    };
    apply();
    return adjustState.subscribe(apply);
  };

  if (clip.kind === "html") {
    const el = document.createElement("iframe");
    el.setAttribute("sandbox", "allow-scripts");
    if (sound && clip.sound) el.allow = "autoplay";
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
    const subscriptions = [tempoState.subscribe(sendTempo), follow(el)];
    return { el, ready, release: () => subscriptions.forEach((stop) => stop()) };
  }

  const url = URL.createObjectURL(clip.blob);
  if (clip.kind === "image") {
    const el = document.createElement("img");
    el.style.cssText = style;
    const ready = loaded(el, "load");
    el.src = url;
    const unfollow = follow(el);
    return {
      el,
      ready,
      release() {
        unfollow();
        URL.revokeObjectURL(url);
      },
    };
  }

  const el = document.createElement("video");
  el.style.cssText = style;
  el.muted = el.loop = el.playsInline = true;
  const synced = () => clip.beats > 0 && Number.isFinite(el.duration);
  const followTempo = () => {
    el.playbackRate = loopRate(tempoState.get(), clip.beats, el.duration, el.currentTime, Date.now());
  };
  let timer = 0;
  let level = 0;
  let fading = 0;
  const audible = !!sound && clip.sound;
  const setVolume = () => {
    if (audible) el.volume = level * sound.volume();
  };
  const setSink = () =>
    applyAudioOutput(el).then(
      () => sound?.sinkFailed(false),
      (error) => {
        // Resta sull'uscita di prima: il video va avanti comunque.
        if ((error as Error).name !== "AbortError") sound?.sinkFailed(true);
      },
    );
  const subscriptions = [follow(el), ...(audible ? [showState.subscribe(setVolume), sinkState.subscribe(setSink)] : [])];
  /** Dopo il primo clic sulla finestra Chrome lascia suonare tutto. */
  const unlock = () => {
    el.muted = false;
    el.play().then(() => sound?.blocked(false), () => {});
  };
  const stopWaiting = () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  const playSound = async () => {
    el.muted = false;
    try {
      await el.play();
      if (el.volume > 0) sound?.blocked(false);
    } catch (error) {
      // AbortError: fermato mentre partiva, ci pensa l'evento "pause".
      if ((error as Error).name !== "NotAllowedError") return;
      // Meglio il video muto che niente, finché non si clicca.
      el.muted = true;
      sound?.blocked(true);
      window.addEventListener("pointerdown", unlock, { once: true });
      window.addEventListener("keydown", unlock, { once: true });
      await el.play();
    }
  };
  // Chrome può fermare il video quando il volume sale da zero, e Windows con i tasti multimediali.
  const keepPlaying = () => {
    playSound().catch((error) => console.error("Video fermo", error));
  };
  if (audible) el.addEventListener("pause", keepPlaying);
  const ready = loaded(el, "loadeddata").then(() => (audible ? setSink() : undefined));
  const start = async () => {
    // Dopo una ricarica il loop riprende dal punto in cui sarebbe arrivato.
    const elapsed = (Date.now() - play.startedAt) / 1000;
    if (elapsed > 3 && Number.isFinite(el.duration)) el.currentTime = elapsed % el.duration;
    if (synced()) {
      followTempo();
      timer = window.setInterval(followTempo, SYNC_EVERY);
    }
    setVolume();
    return audible ? playSound() : el.play();
  };
  el.src = url;
  return {
    el,
    ready,
    start,
    position: () => ({ id: clip.id, time: el.currentTime, duration: el.duration }),
    level(value, ms) {
      clearInterval(fading);
      const from = level;
      const began = performance.now();
      const step = () => {
        const progress = ms > 0 ? Math.min(1, (performance.now() - began) / ms) : 1;
        level = from + (value - from) * progress;
        setVolume();
        if (progress === 1) clearInterval(fading);
      };
      fading = window.setInterval(step, FADE_STEP);
      step();
    },
    release() {
      clearInterval(timer);
      clearInterval(fading);
      subscriptions.forEach((stop) => stop());
      stopWaiting();
      el.removeEventListener("pause", keepPlaying);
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
  /** Nome del ledwall, vuoto per la zona che li copre tutti. */
  private screen: string;
  /** Parte della zona riempita dai contenuti, quando non è tutta. */
  private frame: Area;
  /** Livello dei loghi: senza fondo nero. */
  private clear: boolean;
  private wanted: string | null = null;
  /** Contenuto davvero visibile: diverso da `wanted` finché si carica o si aspetta il battito. */
  private shown: string | null = null;
  private playing: Media | null = null;
  private leaving = 0;
  private media = new Map<Element, Media>();
  private sound?: Sound;
  /** Falso se la stessa grafica suona già in un'altra zona: si sentirebbe l'eco. */
  private loud = true;

  constructor(map: ScreenMap, screen: string, area: Area, clear: boolean, sound?: Sound, frame: Area = { ...area, x: 0, y: 0 }) {
    this.map = map;
    this.area = area;
    this.screen = screen;
    this.frame = frame;
    this.clear = clear;
    this.sound = sound;
    this.el = box(area.x, area.y, area.width, area.height);
  }

  show(play: Play | null, fadeMs: number, at: number, loud: boolean) {
    const key = play?.key ?? null;
    if (loud !== this.loud) {
      this.loud = loud;
      if (key === this.shown) this.media.get(this.el.lastElementChild!)?.level?.(loud ? 1 : 0, fadeMs);
    }
    if (key === this.wanted) return;
    this.wanted = key;
    clearTimeout(this.leaving);
    if (key === this.shown) return; // annullato un cambio non ancora partito
    if (play) this.enter(play, fadeMs).catch((error) => console.error("Contenuto non mostrato", error));
    else if (at > Date.now()) this.leaving = window.setTimeout(() => this.leave(fadeMs), at - Date.now());
    else this.leave(fadeMs);
  }

  private isSpread(clip: Clip, play: Play): boolean {
    return clip.spread && !!play.target && targetScreens(this.map, play.target).length > 1;
  }

  /** Dove mettere il file, rispetto a questa zona. Può sporgere: ogni zona ne mostra la sua parte. */
  private frameOf(clip: Clip, play: Play): Area {
    if (play.canvas) return { ...this.area, x: 0, y: 0 };
    if (!this.isSpread(clip, play)) return this.frame;
    const names = targetScreens(this.map, play.target!);
    const whole = usedArea({ ...this.map, screens: this.map.screens.filter((s) => names.includes(s.name)) });
    return { ...whole, x: whole.x - this.area.x, y: whole.y - this.area.y };
  }

  private async enter(play: Play, fadeMs: number) {
    const layer = box(0, 0, this.area.width, this.area.height);
    if (!this.clear) layer.style.background = "#000";
    layer.style.opacity = "0";
    // Va nel documento prima di caricare: un iframe staccato non parte.
    this.el.append(layer);

    let media: Media | null = null;
    try {
      if (play.clipId === TEST_PATTERN) {
        layer.append(testPattern(this.map));
      } else {
        const clip = await getClip(play.clipId);
        if (!clip) throw new Error("File non presente su questo computer");
        const { x, y, width, height } = this.frameOf(clip, play);
        const screen = this.isSpread(clip, play) ? COMMON : this.screen;
        media = createMedia(clip, play, { width, height }, screen, usedArea(this.map), this.sound);
        this.media.set(layer, media);
        const holder = box(x, y, width, height);
        holder.append(media.el);
        layer.append(holder);
        await media.ready;
      }
    } catch (error) {
      this.remove(layer); // resta in onda quello che c'era
      throw error;
    }

    await waitUntil(play.startedAt);
    // Nel frattempo è stato lanciato altro.
    if (this.wanted !== play.key) return this.remove(layer);
    this.shown = play.key;
    this.playing = media;
    // Su un video il primo fotogramma è già pronto: se non parte resta comunque quello.
    media?.start?.().catch((error) => console.error("Video non avviato", error));

    this.mute(fadeMs, layer);
    media?.level?.(this.loud ? 1 : 0, fadeMs);

    // Un livello trasparente non copre quello di prima, che quindi esce da solo.
    if (this.clear) this.fadeOut(fadeMs, layer);
    await layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fadeMs, fill: "forwards" }).finished;
    while (layer.previousElementSibling) this.remove(layer.previousElementSibling);
  }

  private leave(fadeMs: number) {
    this.shown = null;
    this.playing = null;
    this.mute(fadeMs);
    this.fadeOut(fadeMs);
  }

  position(): Position | null {
    return this.playing?.position?.() ?? null;
  }

  private mute(fadeMs: number, except?: Element) {
    for (const [layer, media] of this.media) if (layer !== except) media.level?.(0, fadeMs);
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
    this.media.get(layer)?.release();
    this.media.delete(layer);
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

  constructor(map: ScreenMap, clear: boolean, sound?: Sound) {
    this.base = new Region(map, COMMON, { x: 0, y: 0, width: map.width, height: map.height }, clear, sound, usedArea(map));
    // Nero pieno fuori dagli schermi, qualunque cosa contenga il file.
    const path = map.screens.map((s) => `M${s.x} ${s.y}h${s.width}v${s.height}h${-s.width}z`).join("");
    this.base.el.style.clipPath = `path("${path}")`;
    this.screens = new Map(map.screens.map((s) => [s.name, new Region(map, s.name, s, clear, sound)]));
    this.els = [this.base, ...this.screens.values()].map((r) => r.el);
  }

  apply(deck: Deck, fadeMs: number, at: number) {
    this.base.show(deck.base, fadeMs, at, true);
    const sounding = new Set<string>();
    for (const [name, region] of this.screens) {
      const play = deck.screens[name] ?? null;
      region.show(play, fadeMs, at, !play || !sounding.has(play.key));
      if (play) sounding.add(play.key);
    }
  }

  positions(): Position[] {
    return [this.base, ...this.screens.values()].map((r) => r.position()).filter((p) => p !== null);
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

  constructor(host: HTMLElement, map: ScreenMap, fit: boolean, sound?: Sound) {
    this.map = map;
    this.fit = fit;
    this.root = box(0, 0, map.width, map.height);
    this.root.style.transformOrigin = "0 0";

    this.main = new Layer(map, false, sound);
    this.over = new Layer(map, true, sound);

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

  positions = (): Position[] => [...this.main.positions(), ...this.over.positions()];

  destroy() {
    window.removeEventListener("resize", this.resize);
    this.main.destroy();
    this.over.destroy();
    this.root.remove();
  }
}

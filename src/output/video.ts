import type { Play } from "@/core/show";
import { autoBeats, followsMusic } from "@/core/music";
import { loopRate } from "@/core/tempo";
import { applyAudioOutput } from "@/lib/audio-output";
import type { Clip } from "@/lib/clips";
import type { Position } from "@/lib/positions";
import { musicState, showState, sinkState, tempoState } from "@/lib/shared-state";

/** Volume generale e problemi da segnalare: Chrome che aspetta un clic, uscita audio che non risponde. */
export type Sound = { volume: () => number; blocked: (value: boolean) => void; sinkFailed: (value: boolean) => void };

/** Riproduce un file; dove e come si vede lo decide chi lo usa. */
export type Player = {
  el: HTMLVideoElement;
  ready: Promise<unknown>;
  start: () => Promise<void>;
  /** Porta l'audio del file a questo livello (0-1) nel tempo della dissolvenza. */
  level: (value: number, ms: number) => void;
  position: () => Position;
  follows: () => boolean;
  release: () => void;
};

const FADE_STEP = 40; // ms
const MEASURE_EVERY = 2000; // ms
/** L'anteprima è piccola: meno pixel e meno fotogrammi, per lasciare il lavoro ai ledwall. */
const PREVIEW_SCALE = 0.4;
const PREVIEW_EVERY = 90; // ms
const SYNC_EVERY = 100; // ms

export const loaded = (el: HTMLElement, name: string) =>
  new Promise((resolve, reject) => {
    el.addEventListener(name, resolve, { once: true });
    el.addEventListener("error", () => reject(new Error("File non riproducibile")), { once: true });
  });

/** Conta i fotogrammi mostrati e persi: serve a capire se un file è troppo pesante per il PC. */
function frameMeter(el: HTMLVideoElement) {
  let since = performance.now();
  let total = 0;
  let dropped = 0;
  let result: { fps: number | null; lost: number } = { fps: null, lost: 0 };
  return () => {
    const elapsed = performance.now() - since;
    if (elapsed >= MEASURE_EVERY) {
      const now = el.getVideoPlaybackQuality();
      const frames = now.totalVideoFrames - total;
      const missed = now.droppedVideoFrames - dropped;
      if (frames > 0) result = { fps: ((frames - missed) * 1000) / elapsed, lost: (missed / frames) * 100 };
      since = performance.now();
      total = now.totalVideoFrames;
      dropped = now.droppedVideoFrames;
    }
    return result;
  };
}

/** `sound` manca nelle anteprime, che sono sempre mute. */
export function createPlayer(clip: Clip, play: Play, sound?: Sound): Player {
  const url = URL.createObjectURL(clip.blob);
  const el = document.createElement("video");
  el.muted = el.loop = el.playsInline = true;
  /** Un file con il suo audio, spot o parlato, non va né accelerato né fatto pulsare senza che lo si chieda. */
  const follows = () => {
    const decoded = (el as { webkitAudioDecodedByteCount?: number }).webkitAudioDecodedByteCount ?? 1;
    return followsMusic(clip, clip.sound && decoded > 0);
  };
  let beats = 0;
  const followTempo = () => {
    if (!Number.isFinite(el.duration)) return;
    const tempo = tempoState.get();
    beats = clip.beats || (musicState.get().on && follows() ? autoBeats(el.duration, tempo.bpm, beats) : 0);
    const rate = beats ? loopRate(tempo, beats, el.duration, el.currentTime, Date.now()) : 1;
    if (rate !== el.playbackRate) el.playbackRate = rate;
  };
  const measure = frameMeter(el);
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
  const subscriptions = audible ? [showState.subscribe(setVolume), sinkState.subscribe(setSink)] : [];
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
    followTempo();
    timer = window.setInterval(followTempo, SYNC_EVERY);
    setVolume();
    return audible ? playSound() : el.play();
  };
  el.src = url;
  return {
    el,
    ready,
    start,
    position: () => ({ id: clip.id, time: el.currentTime, duration: el.duration, ...measure() }),
    follows,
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

type Shared = { player: Player; started: Promise<void> | null; levels: Map<symbol, number> };
const shared = new Map<string, Shared>();

/**
 * Lo stesso lancio su più ledwall usa un solo video: decodificarlo una volta per ledwall
 * fa scattare i file pesanti. Si chiude quando l'ultimo ledwall lo lascia.
 */
export function sharePlayer(clip: Clip, play: Play, sound?: Sound): Player {
  let entry = shared.get(play.key);
  if (!entry) shared.set(play.key, (entry = { player: createPlayer(clip, play, sound), started: null, levels: new Map() }));
  const { player, levels } = entry;
  const current = entry;
  const user = Symbol();
  levels.set(user, 0);
  return {
    ...player,
    start: () => (current.started ??= player.start()),
    level(value, ms) {
      levels.set(user, value);
      player.level(Math.max(...levels.values()), ms);
    },
    release() {
      if (!levels.delete(user) || levels.size > 0) return;
      if (shared.get(play.key) === current) shared.delete(play.key);
      player.release();
    },
  };
}

/** Disegna un video su un canvas a ogni fotogramma nuovo; nelle anteprime più di rado. */
export function mirror(video: HTMLVideoElement, preview: boolean) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const paint = () => {
    if (video.readyState >= 2) context.drawImage(video, 0, 0, canvas.width, canvas.height);
  };
  let handle = 0;
  let last = -Infinity;
  const next = (now: number) => {
    if (!preview || now - last >= PREVIEW_EVERY) {
      last = now;
      paint();
    }
    handle = video.requestVideoFrameCallback(next);
  };
  handle = video.requestVideoFrameCallback(next);
  return {
    canvas,
    paint,
    /** Mai più grande del file: i pixel in più sarebbero solo lavoro sprecato. */
    resize(boxWidth: number, boxHeight: number) {
      const scale = preview ? PREVIEW_SCALE : 1;
      const [width, height] = [boxWidth * scale, boxHeight * scale];
      const w = Math.max(1, Math.round(Math.min(width, video.videoWidth || width)));
      const h = Math.max(1, Math.round(Math.min(height, video.videoHeight || height)));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      paint();
    },
    stop: () => video.cancelVideoFrameCallback(handle),
  };
}

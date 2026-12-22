import { TEST_PATTERN, WHOLE, commit, isOnAir, launch, placed, plays, stopAll, stopClip, type Show } from "@/core/show";
import { nextBeat } from "@/core/tempo";
import type { Clip } from "./clips";
import { autoState, cueState, mapState, placementState, showState, tempoState } from "./shared-state";

const PRELOAD = 150; // ms per caricare il file prima del battito

type Launchable = Pick<Clip, "id" | "target" | "over">;

/** Com'era lo show prima dei lanci ancora in attesa del battito, per poterli annullare. */
let before: { show: Show; keys: string[] } | null = null;

const newPlay = (clipId: string, startedAt: number) => ({ key: crypto.randomUUID(), clipId, startedAt });

function launchTime(show: Show): number {
  const now = Date.now();
  return show.quantize ? nextBeat(tempoState.get(), show.quantize, now + PRELOAD) : now;
}

function goLive(next: Show) {
  const now = Date.now();
  const old = showState.get();
  const waiting = plays(next).filter((p) => p.startedAt > now).map((p) => p.key);
  const pending = plays(old).some((p) => p.startedAt > now && before?.keys.includes(p.key));
  before = waiting.length ? { show: before && pending ? before.show : old, keys: waiting } : null;
  showState.set(next);
}

/** Lancia o toglie una grafica in sala. */
export function toggleLive(clip: Launchable) {
  const { id, over } = clip;
  const show = showState.get();
  const play = plays(show).find((p) => p.clipId === id);
  if (!play) return goLive(launch(show, mapState.get(), newPlay(id, launchTime(show)), placed(placementState.get(), clip), over));
  if (play.startedAt > Date.now() && before?.keys.includes(play.key)) {
    const { base, screens, over: logos } = before.show;
    before = null;
    return showState.set({ ...show, base, screens, over: logos, at: 0 });
  }
  showState.set(stopClip(show, id));
}

/** Lancia o toglie una grafica nella prova; al primo tocco la prova parte da ciò che è in onda. */
export function toggleCue(clip: Launchable) {
  const { id, over } = clip;
  const show = cueState.get().show ?? showState.get();
  const next = isOnAir(show, id) ? stopClip(show, id) : launch(show, mapState.get(), newPlay(id, Date.now()), placed(placementState.get(), clip), over);
  cueState.set({ on: true, show: next });
}

export function sendCue() {
  const cue = cueState.get();
  if (!cue.on || !cue.show) return;
  const live = showState.get();
  goLive(commit(live, cue.show, launchTime(live)));
  cueState.set({ on: true, show: null });
}

/** Ferma anche il cambio automatico, altrimenti dopo poco tornerebbe qualcosa in onda. */
export function clearAll() {
  before = null;
  autoState.set({ ...autoState.get(), on: false });
  showState.set(stopAll(showState.get()));
}

export function toggleTest() {
  const show = showState.get();
  showState.set(
    isOnAir(show, TEST_PATTERN) ? stopClip(show, TEST_PATTERN) : launch(show, mapState.get(), newPlay(TEST_PATTERN, Date.now()), WHOLE),
  );
}

/** Applica una modifica a una grafica già in onda o in prova, senza ricominciare il loop. Si sposta solo se `moved`. */
export function refreshClip(clip: Launchable, moved: boolean) {
  const { id, over } = clip;
  const update = (show: Show) => {
    const play = plays(show).find((p) => p.clipId === id);
    if (!play) return;
    const target = (!moved && play.target) || placed(placementState.get(), clip);
    return launch(stopClip(show, id), mapState.get(), { ...play, key: crypto.randomUUID() }, target, over);
  };
  const live = update(showState.get());
  if (live) showState.set(live);
  const cue = cueState.get();
  const next = cue.show && update(cue.show);
  if (next) cueState.set({ ...cue, show: next });
}

/** Toglie da onda e prova le grafiche per cui `gone` è vero. */
export function dropClips(gone: (clipId: string) => boolean) {
  const drop = (show: Show) =>
    plays(show)
      .filter((p) => p.clipId !== TEST_PATTERN && gone(p.clipId))
      .reduce((s, p) => stopClip(s, p.clipId), show);
  before = null;
  showState.set(drop(showState.get()));
  const cue = cueState.get();
  if (cue.show) cueState.set({ ...cue, show: drop(cue.show) });
}

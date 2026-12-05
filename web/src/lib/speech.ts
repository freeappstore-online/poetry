import type { Poem } from '../catalog/types';
import { fallbackRecording, recordingTake } from '../audio/recordings';
import type { RecordedTake } from './communityAudio';
import { lineAtTime, lineStartSec, spokenLines } from './poems';
import {
  browserStore,
  clampRate,
  loadLibrary,
  saveLibrary,
  type KeyValueStore,
  type LibraryData,
} from './storage';

/** A prepared recording. Tests pass a fake; the app uses one `<audio>` element. */
export interface Clip {
  load(url: string): void;
  play(): Promise<void> | void;
  pause(): void;
  seek(seconds: number): void;
  rate(value: number): void;
  readonly currentTime: number;
  readonly duration: number;
  onTime(listener: () => void): void;
  onEnded(listener: () => void): void;
  onError(listener: (message: string) => void): void;
  /** Runs once the duration is known, including immediately when it already is. */
  onReady(listener: (duration: number) => void): void;
}

export interface RecordedAudio {
  clip: Clip;
  take(poemId: string): RecordedTake | null;
  fallback?(poemId: string): RecordedTake | null;
}

export type PlayStatus = 'idle' | 'playing' | 'paused';
export type PlaySource = 'recording' | null;

export interface PlayerSnapshot {
  poemId: string | null;
  line: number;
  /** Word within the line, or -1 when the whole line is current. */
  word: number;
  status: PlayStatus;
  source: PlaySource;
  synchronized: boolean;
  credit: RecordedTake['credit'] | null;
  rate: number;
  follow: boolean;
  continueNext: boolean;
  voices: Record<string, string>;
  error: string | null;
  favorites: string[];
  recent: string[];
  progressPoemId: string | null;
  progressLine: number;
}

export interface Player {
  getSnapshot: () => PlayerSnapshot;
  subscribe: (listener: () => void) => () => void;
  play: (poem: Poem, options?: { fromLine?: number; queue?: Poem[] }) => void;
  pause: () => void;
  resume: () => void;
  toggle: (poem: Poem, queue?: Poem[]) => void;
  stop: () => void;
  seekLine: (line: number) => void;
  next: () => void;
  previous: () => void;
  setRate: (rate: number) => void;
  setFollow: (follow: boolean) => void;
  setContinueNext: (on: boolean) => void;
  setVoice: (language: string, voiceURI: string) => void;
  toggleFavorite: (poemId: string) => void;
  remember: (poemId: string) => void;
}

function snapshotFrom(library: LibraryData, extra?: Partial<PlayerSnapshot>): PlayerSnapshot {
  return {
    poemId: null,
    line: 0,
    word: -1,
    status: 'idle',
    source: null,
    synchronized: true,
    credit: null,
    rate: library.rate,
    follow: library.follow,
    continueNext: library.continueNext,
    voices: library.voices,
    error: null,
    favorites: library.favorites,
    recent: library.recent,
    progressPoemId: library.progress?.poemId ?? null,
    progressLine: library.progress?.line ?? 0,
    ...extra,
  };
}

export function createPlayer(store: KeyValueStore, recorded?: RecordedAudio): Player {
  let library = loadLibrary(store);
  let snapshot = snapshotFrom(library);
  let poem: Poem | null = null;
  let queue: Poem[] = [];
  let token = 0;
  let mode: 'clip' | 'none' = 'none';
  let activeTake: RecordedTake | null = null;
  let resumeSeconds: number | null = null;
  const listeners = new Set<() => void>();
  const clip = recorded?.clip;

  function persist() {
    saveLibrary(store, library);
  }

  function emit(next: Partial<PlayerSnapshot>) {
    snapshot = { ...snapshot, ...next };
    for (const listener of listeners) listener();
  }

  function silence() {
    token += 1;
    clip?.pause();
  }

  function saveProgress(line: number) {
    if (!poem) return;
    library = { ...library, progress: { poemId: poem.id, line } };
    persist();
    emit({ progressPoemId: poem.id, progressLine: line });
  }

  function queueAfter(current: Poem): Poem | null {
    const shelf = queue.length > 0 ? queue : [current];
    const index = shelf.findIndex((item) => item.id === current.id);
    if (index < 0) return null;
    return shelf[index + 1] ?? null;
  }

  function finishPoem() {
    if (!poem) return;
    const following = snapshot.continueNext ? queueAfter(poem) : null;
    const shelf = queue;
    poem = null;
    mode = 'none';
    emit({ poemId: null, status: 'idle', line: 0, word: -1, source: null });
    if (following) play(following, { queue: shelf });
    else clearMedia();
  }

  function failClip(my: number, take: RecordedTake) {
    if (my !== token || !poem) return;
    clip?.pause();
    if (take.synchronized === false) {
      const fallback = recorded?.fallback?.(poem.id);
      if (fallback) { startClip(fallback, 0); return; }
    }
    emit({ status: 'paused', source: 'recording', error: 'This recording did not play.' });
    syncPlaybackState('paused');
  }

  function startClip(take: RecordedTake, index: number, fromSeconds?: number) {
    if (!poem || !clip) return;
    mode = 'clip';
    activeTake = take;
    const my = ++token;
    const current = poem;
    const lines = spokenLines(current).map((item) => item.text);
    emit({ line: take.synchronized === false ? -1 : index, word: -1, status: 'playing', error: null, poemId: current.id, source: 'recording', synchronized: take.synchronized !== false, credit: take.credit ?? null });
    saveProgress(take.synchronized === false ? 0 : index);
    syncPlaybackState('playing');
    clip.onTime(() => {
      if (my !== token || !poem || mode !== 'clip') return;
      if (take.synchronized === false) return;
      const line = lineAtTime(lines, take.segments, clip.currentTime, clip.duration);
      if (line === snapshot.line) return;
      emit({ line, word: -1 });
      saveProgress(line);
    });
    clip.onEnded(() => {
      if (my !== token) return;
      finishPoem();
    });
    clip.onError(() => failClip(my, take));
    clip.load(take.url);
    clip.rate(library.rate);
    clip.onReady((duration) => {
      if (my !== token) return;
      clip.seek(fromSeconds ?? (take.synchronized === false ? 0 : lineStartSec(lines, take.segments, index, duration)));
    });
    const started = clip.play();
    if (started && typeof started.then === 'function') {
      void started.catch(() => failClip(my, take));
    }
  }

  function startAt(index: number) {
    if (!poem) return;
    const take = recorded?.take(poem.id) ?? null;
    if (take && clip) {
      startClip(take, index);
      return;
    }
    activeTake = null; resumeSeconds = null;
    saveProgress(index);
    emit({
      poemId: poem.id,
      line: index,
      word: -1,
      status: 'paused',
      source: null,
      synchronized: true,
      credit: null,
      error: 'No recording of this poem yet.',
    });
    syncPlaybackState('paused');
  }

  function play(nextPoem: Poem, options?: { fromLine?: number; queue?: Poem[] }) {
    silence();
    resumeSeconds = null;
    poem = nextPoem;
    queue = options?.queue?.length ? options.queue : [nextPoem];
    const lines = spokenLines(nextPoem);
    const from = Math.min(Math.max(options?.fromLine ?? 0, 0), Math.max(lines.length - 1, 0));
    library = {
      ...library,
      recent: [nextPoem.id, ...library.recent.filter((id) => id !== nextPoem.id)].slice(0, 24),
    };
    persist();
    emit({
      poemId: nextPoem.id,
      recent: library.recent,
      error: null,
    });
    syncMedia(nextPoem);
    startAt(from);
  }

  function pause() {
    if (snapshot.status !== 'playing') return;
    resumeSeconds = activeTake?.synchronized === false && clip ? clip.currentTime : null;
    silence();
    emit({ status: 'paused' });
    syncPlaybackState('paused');
  }

  function resume() {
    if (!poem || snapshot.status === 'playing') return;
    if (resumeSeconds !== null && activeTake) { startClip(activeTake, 0, resumeSeconds); return; }
    startAt(snapshot.line);
  }

  function stop() {
    silence();
    poem = null;
    mode = 'none';
    activeTake = null; resumeSeconds = null;
    emit({ poemId: null, status: 'idle', line: 0, word: -1, error: null, source: null });
    clearMedia();
  }

  function seekLine(line: number) {
    if (!poem) return;
    if (!snapshot.synchronized) return;
    const count = spokenLines(poem).length;
    const next = Math.min(Math.max(line, 0), Math.max(count - 1, 0));
    if (snapshot.status === 'playing') startAt(next);
    else {
      saveProgress(next);
      emit({ line: next, word: -1 });
    }
  }

  function step(dir: 1 | -1) {
    if (!poem) return;
    const shelf = queue.length > 0 ? queue : [poem];
    const index = shelf.findIndex((item) => item.id === poem?.id);
    const target = shelf[index + dir];
    if (!target) return;
    play(target, { queue: shelf });
  }

  function setLibrary(next: LibraryData, patch: Partial<PlayerSnapshot>) {
    library = next;
    persist();
    emit(patch);
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    play,
    pause,
    resume,
    toggle: (nextPoem, nextQueue) => {
      if (snapshot.poemId === nextPoem.id && snapshot.status === 'playing') pause();
      else if (snapshot.poemId === nextPoem.id && snapshot.status === 'paused') resume();
      else play(nextPoem, { ...(nextQueue ? { queue: nextQueue } : {}) });
    },
    stop,
    seekLine,
    next: () => step(1),
    previous: () => step(-1),
    setRate: (rate) => {
      const next = clampRate(rate);
      setLibrary({ ...library, rate: next }, { rate: next });
      if (mode === 'clip') clip?.rate(next);
    },
    setFollow: (follow) => setLibrary({ ...library, follow }, { follow }),
    setContinueNext: (continueNext) => setLibrary({ ...library, continueNext }, { continueNext }),
    setVoice: (language, voiceURI) => {
      const voices = { ...library.voices };
      if (voiceURI) voices[language] = voiceURI;
      else delete voices[language];
      setLibrary({ ...library, voices }, { voices });
    },
    toggleFavorite: (poemId) => {
      const favorites = library.favorites.includes(poemId)
        ? library.favorites.filter((id) => id !== poemId)
        : [poemId, ...library.favorites];
      setLibrary({ ...library, favorites }, { favorites });
    },
    remember: (poemId) => {
      if (library.recent[0] === poemId) return;
      const recent = [poemId, ...library.recent.filter((id) => id !== poemId)].slice(0, 24);
      setLibrary({ ...library, recent }, { recent });
    },
  };
}

function syncMedia(poem: Poem) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: poem.title,
    artist: poem.poet,
    album: 'Poetry',
  });
}

function syncPlaybackState(state: 'playing' | 'paused') {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  navigator.mediaSession.playbackState = state;
}

function clearMedia() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = null;
  navigator.mediaSession.playbackState = 'none';
}

export function browserClip(): Clip {
  let audio: HTMLAudioElement | null = null;
  let timeListener = () => {};
  let endListener = () => {};
  let errorListener = (_message: string) => {};
  let readyListener: ((duration: number) => void) | null = null;

  const element = () => {
    if (typeof Audio === 'undefined') return null;
    if (!audio) {
      audio = new Audio();
      audio.preload = 'auto';
      audio.ontimeupdate = () => timeListener();
      audio.onended = () => endListener();
      audio.onerror = () => errorListener('This recording did not play.');
    }
    return audio;
  };

  return {
    load(url) {
      const el = element();
      if (!el || el.src === url) return;
      el.src = url;
    },
    play() {
      return element()?.play();
    },
    pause() {
      audio?.pause();
    },
    seek(seconds) {
      if (!audio) return;
      try {
        audio.currentTime = seconds;
      } catch {
        /* The element has no metadata yet. onReady seeks again. */
      }
    },
    rate(value) {
      if (audio) audio.playbackRate = value;
    },
    get currentTime() {
      return audio?.currentTime ?? 0;
    },
    get duration() {
      const duration = audio?.duration ?? 0;
      return Number.isFinite(duration) ? duration : 0;
    },
    onTime(listener) {
      timeListener = listener;
    },
    onEnded(listener) {
      endListener = listener;
    },
    onError(listener) {
      errorListener = listener;
    },
    onReady(listener) {
      readyListener = listener;
      const el = element();
      if (!el) return;
      const run = () => {
        if (readyListener !== listener) return;
        listener(Number.isFinite(el.duration) ? el.duration : 0);
      };
      if (el.readyState >= 1) run();
      else el.addEventListener('loadedmetadata', run, { once: true });
    },
  };
}

export const player = createPlayer(browserStore(), {
  clip: browserClip(),
  take: recordingTake,
  fallback: fallbackRecording,
});

export function bindMediaKeys(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const actions: [MediaSessionAction, () => void][] = [
    ['play', () => player.resume()],
    ['pause', () => player.pause()],
    ['nexttrack', () => player.next()],
    ['previoustrack', () => player.previous()],
  ];
  for (const [action, handler] of actions) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      /* This browser does not support the action. */
    }
  }
}

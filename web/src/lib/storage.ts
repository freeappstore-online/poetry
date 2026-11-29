const KEY = 'poetry:library';

export interface Progress {
  poemId: string;
  line: number;
}

export interface LibraryData {
  favorites: string[];
  recent: string[];
  progress: Progress | null;
  /** Speech rate, 0.5–2. */
  rate: number;
  /** Keep the current line in view while listening. */
  follow: boolean;
  /** When a poem ends, start the next one in the same queue. */
  continueNext: boolean;
  /** Preferred device voice URI, keyed by language code. */
  voices: Record<string, string>;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_LIBRARY: LibraryData = {
  favorites: [],
  recent: [],
  progress: null,
  rate: 1,
  follow: true,
  continueNext: true,
  voices: {},
};

export function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.min(2, Math.max(0.5, Math.round(rate * 20) / 20));
}

export function sanitizeLibrary(value: unknown): LibraryData {
  const raw = value && typeof value === 'object' ? (value as Partial<LibraryData>) : {};
  const strings = (rows: unknown) =>
    Array.isArray(rows) ? rows.filter((row): row is string => typeof row === 'string') : [];
  const progress = raw.progress;
  const voices: Record<string, string> = {};
  if (raw.voices && typeof raw.voices === 'object') {
    for (const [code, uri] of Object.entries(raw.voices)) {
      if (typeof uri === 'string' && uri) voices[code] = uri;
    }
  }
  return {
    favorites: strings(raw.favorites),
    recent: strings(raw.recent).slice(0, 24),
    progress:
      progress &&
      typeof progress.poemId === 'string' &&
      typeof progress.line === 'number' &&
      progress.line >= 0
        ? { poemId: progress.poemId, line: Math.floor(progress.line) }
        : null,
    rate: clampRate(typeof raw.rate === 'number' ? raw.rate : 1),
    follow: raw.follow !== false,
    continueNext: raw.continueNext !== false,
    voices,
  };
}

export function loadLibrary(store: KeyValueStore): LibraryData {
  try {
    const raw = store.getItem(KEY);
    if (!raw) return { ...DEFAULT_LIBRARY, voices: {} };
    return sanitizeLibrary(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LIBRARY, voices: {} };
  }
}

export function saveLibrary(store: KeyValueStore, data: LibraryData): void {
  store.setItem(KEY, JSON.stringify(data));
}

export function browserStore(): KeyValueStore {
  if (typeof localStorage === 'undefined') {
    const memory = new Map<string, string>();
    return {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
    };
  }
  return localStorage;
}

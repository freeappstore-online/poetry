import config from '../audio/config.json';

/** Kokoro v1.0 English set. Empty until the narration workflow records the id. */
export const COMMUNITY_SET: string | null = config.communitySet || null;
export const COMMUNITY_VOICE = config.voice;
export const COMMUNITY_ENGINE = config.engine;
export const COMMUNITY_LANGUAGE = config.language;

const API = 'https://api.freeappstore.online';

export interface RecordedTake {
  url: string;
  /** False for human readings without timings. No line seeking or highlighting. */
  synchronized?: boolean;
  credit?: { reader: string; source: string; generated?: boolean };
  /** `[charStart, charEnd, startSec, endSec]` into `narrationText`. Empty when meta is missing. */
  segments: Array<[number, number, number, number]>;
}

const takes = new Map<string, RecordedTake>();
let pending: Promise<void> | null = null;

function asSegments(value: unknown): RecordedTake['segments'] {
  if (!Array.isArray(value)) return [];
  const segments: RecordedTake['segments'] = [];
  for (const row of value) {
    if (!Array.isArray(row) || row.length < 4) continue;
    const [start, end, from, to] = row;
    if ([start, end, from, to].every((part) => typeof part === 'number' && Number.isFinite(part))) {
      segments.push([start, end, from, to]);
    }
  }
  return segments;
}

function absolute(url: string): string {
  return new URL(url, API).href;
}

async function load(): Promise<void> {
  if (!COMMUNITY_SET) return;
  const response = await fetch(
    `${API}/v1/apps/poetry/generation/sets/${encodeURIComponent(COMMUNITY_SET)}/manifest`,
  );
  if (!response.ok) throw new Error(`manifest ${response.status}`);
  const body = (await response.json()) as { artifacts?: Array<{ key?: string; url?: string; metaUrl?: string }> };
  const artifacts = body.artifacts ?? [];
  await Promise.all(
    artifacts.map(async (artifact) => {
      if (!artifact.key || !artifact.url) return;
      let segments: RecordedTake['segments'] = [];
      if (artifact.metaUrl) {
        try {
          const meta = await fetch(absolute(artifact.metaUrl));
          if (meta.ok) segments = asSegments(((await meta.json()) as { segments?: unknown }).segments);
        } catch {
          segments = [];
        }
      }
      takes.set(artifact.key, { url: absolute(artifact.url), segments });
    }),
  );
}

/** Fetch published Kokoro recordings. Playback does not use them. */
export function whenReady(): Promise<void> {
  if (!COMMUNITY_SET) return Promise.resolve();
  pending ??= load().catch(() => {
    pending = null;
  });
  return pending;
}

export function peekTake(poemId: string): RecordedTake | null {
  return takes.get(poemId) ?? null;
}

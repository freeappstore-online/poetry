import type { RecordedTake } from '../lib/communityAudio';
import SEGMENTS from './segments.json';

/** A shelf recording vendored at `/audio/<poemId>.m4a`. */
export interface RecordingCredit {
  reader: string;
  /** Model or item page for the reading. */
  source: string;
  /** A generated voice, not a person reading. */
  generated?: boolean;
}

/**
 * English poems play the Kokoro narrations accepted in the community set (`communitySet` in
 * config.json), vendored with their sentence timings. Russian poems stay quiet until people
 * record them.
 */
const KOKORO: RecordingCredit = {
  reader: 'Kokoro, voice af_heart',
  source: 'https://huggingface.co/hexgrad/Kokoro-82M',
  generated: true,
};

// JSON widens the 4-tuples to number[][]; the catalog test checks every entry.
const TIMINGS = SEGMENTS as unknown as Record<string, RecordedTake['segments']>;

export function recordingFor(poemId: string): RecordingCredit | null {
  return TIMINGS[poemId] ? KOKORO : null;
}

/** Shelf file for a poem, or null when this app has no recording. */
export function recordingTake(poemId: string): RecordedTake | null {
  const segments = TIMINGS[poemId];
  if (!segments) return null;
  return { url: `/audio/${poemId}.m4a`, segments };
}

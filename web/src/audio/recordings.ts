import type { RecordedTake } from '../lib/communityAudio';
import SEGMENTS from './segments.json';
import { forgetHumanReading, humanReadingFor, readingUrl } from '../lib/humanReadings';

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
  const human = humanReadingFor(poemId);
  if (human) return { reader: human.reader, source: 'https://creativecommons.org/licenses/by/4.0/' };
  return TIMINGS[poemId] ? KOKORO : null;
}

/** Shelf file for a poem, or null when this app has no recording. */
export function recordingTake(poemId: string): RecordedTake | null {
  const human = humanReadingFor(poemId);
  if (human) return { url: readingUrl(human), segments: [], synchronized: false, credit: recordingFor(poemId)! };
  const segments = TIMINGS[poemId];
  if (!segments) return null;
  return { url: `/audio/${poemId}.m4a?v=spoken-volume-1`, segments, credit: KOKORO };
}

/** A removed/unreachable human take falls back to the bundled English narration. */
export function fallbackRecording(poemId: string): RecordedTake | null {
  forgetHumanReading(poemId);
  return recordingTake(poemId);
}

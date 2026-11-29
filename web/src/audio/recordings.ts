import type { RecordedTake } from '../lib/communityAudio';

/** A public-domain LibriVox reading vendored at `/audio/<poemId>.mp3`. */
export interface RecordingCredit {
  reader: string;
  /** Catalog or item page for the reading. */
  source: string;
}

/**
 * Volunteer readers, public domain in the United States.
 * One file per English poem. Russian poems are absent on purpose.
 */
const RECORDINGS: Record<string, RecordingCredit> = {
  'en-ozymandias': {
    reader: 'Martin Clifton',
    source: 'https://librivox.org/ozymandias-of-egypt-by-percy-bysshe-shelley/',
  },
  'en-sonnet-18': {
    reader: 'Leonard Wilson',
    source: 'https://archive.org/details/sonnet_18_1604.poem_librivox',
  },
  'en-sonnet-116': {
    reader: 'Martin Clifton',
    source: 'https://librivox.org/sonnet-116-by-william-shakespeare/',
  },
  'en-sonnet-29': {
    reader: 'Bruce Kachuk',
    source: 'https://librivox.org/shakespeare-sonnet-29-by-william-shakespeare/',
  },
  'en-sonnet-130': {
    reader: 'Leonard Wilson',
    source: 'https://archive.org/details/sonnet_130_1604.poem_librivox',
  },
  'en-the-tyger': {
    reader: 'Martin Clifton',
    source: 'https://archive.org/details/tiger_librivox',
  },
  'en-daffodils': {
    reader: 'Martin Clifton',
    source: 'https://librivox.org/i-wandered-lonely-as-a-cloud-by-william-wordsworth/',
  },
  'en-annabel-lee': {
    reader: 'Jeana Wei',
    source: 'https://archive.org/details/shortpoetry119_1305_librivox',
  },
  'en-the-raven': {
    reader: 'Chris Goringe',
    source: 'https://archive.org/details/raven',
  },
  'en-because-i-could-not-stop-for-death': {
    reader: 'Leonard Wilson',
    source: 'https://librivox.org/because-i-could-not-stop-for-death-by-emily-dickinson/',
  },
  'en-hope-is-the-thing-with-feathers': {
    reader: 'Halle Kill',
    source: 'https://archive.org/details/shortpoetry119_1305_librivox',
  },
  'en-im-nobody': {
    reader: 'Justin Brett',
    source: 'https://librivox.org/im-nobody-by-emily-dickinson/',
  },
  'en-she-walks-in-beauty': {
    reader: 'Alan Mapstone',
    source: 'https://librivox.org/famous-poems-a-new-anthology-of-lyrics-and-ballads-by-various/',
  },
  'en-a-red-red-rose': {
    reader: 'Kerry Adams',
    source: 'https://librivox.org/famous-poems-a-new-anthology-of-lyrics-and-ballads-by-various/',
  },
  'en-the-passionate-shepherd': {
    reader: 'Leonard Wilson',
    source: 'https://archive.org/details/passionateshepherd_love_1210_librivox',
  },
};

export function recordingFor(poemId: string): RecordingCredit | null {
  return RECORDINGS[poemId] ?? null;
}

/** Shelf file for a poem, or null when this app has no recording. */
export function recordingTake(poemId: string): RecordedTake | null {
  if (!RECORDINGS[poemId]) return null;
  return { url: `/audio/${poemId}.mp3`, segments: [] };
}

import type { RecordedTake } from '../lib/communityAudio';

/** A shelf recording vendored at `/audio/<poemId>.mp3`. */
export interface RecordingCredit {
  reader: string;
  /** Catalog or item page for the reading. */
  source: string;
  /** A generated voice sample. LibriVox readings omit this. */
  generated?: boolean;
}

/**
 * LibriVox readers are public domain in the United States.
 * A Russian poem stays quiet until one of those readings, or a generated
 * sample kept for a voice check, is vendored here.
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
  'ru-ya-vas-lyubil': {
    reader: 'Ernst Pattynama',
    source: 'https://archive.org/details/multilingual_short_works_013_1507_librivox',
  },
  'ru-noch-ulitsa': {
    reader: 'Anastasiia Solokha',
    source: 'https://librivox.org/multilingual-short-works-collection-012-by-various/',
  },
  'ru-pamyatnik-pushkin': {
    reader: 'Kazbek',
    source: 'https://librivox.org/multilingual-short-works-collection-024-poetry-prose-by-various/',
  },
  'ru-pamyatnik-derzhavin': {
    reader: 'Kazbek',
    source: 'https://librivox.org/multilingual-short-works-collection-024-poetry-prose-by-various/',
  },
  'ru-chto-v-imeni': {
    reader: 'tovarisch',
    source: 'https://librivox.org/librivox-multilingual-short-works-collection-008/',
  },
  'ru-poslushayte': {
    reader: 'Anastasiia Solokha',
    source: 'https://librivox.org/multilingual-short-works-collection-012-by-various/',
  },
  'ru-rossiya': {
    reader: 'tovarisch',
    source: 'https://librivox.org/librivox-multilingual-short-works-collection-007/',
  },
  'ru-teni-sizye': {
    reader: 'argrig',
    source: 'https://librivox.org/multilingual-poetry-collection-002/',
  },
  'ru-umom-rossiyu': {
    reader: 'Irina (Piper)',
    source: 'https://huggingface.co/rhasspy/piper-voices/tree/main/ru/ru_RU/irina/medium',
    generated: true,
  },
  'ru-shepot': {
    reader: 'Irina (Piper)',
    source: 'https://huggingface.co/rhasspy/piper-voices/tree/main/ru/ru_RU/irina/medium',
    generated: true,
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

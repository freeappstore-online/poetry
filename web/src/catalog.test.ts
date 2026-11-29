import { expect, it } from 'vitest';
import { POEMS, assertCatalog } from './catalog';
import { LANGUAGES } from './catalog/languages';
import { englishJobs, narrationText as sharedNarration } from './lib/narration.mjs';
import { filterPoems, lineAtChar, lineAtTime, lineStartSec, narrationText, spokenLines, wordIndexAt } from './lib/poems';
import { createPlayer, type Clip, type Speaker } from './lib/speech';
import { sanitizeLibrary, type KeyValueStore } from './lib/storage';

it('ships a valid multilingual catalog', () => {
  expect(assertCatalog()).toEqual([]);
  expect(POEMS.filter((poem) => poem.language === 'en').length).toBeGreaterThan(10);
  expect(POEMS.filter((poem) => poem.language === 'ru').length).toBeGreaterThan(8);
  for (const language of LANGUAGES) {
    expect(POEMS.some((poem) => poem.language === language.code)).toBe(true);
  }
});

it('sorts the shelf by language, then poet', () => {
  const ordered = filterPoems(POEMS, { sort: 'poet' });
  expect(ordered[0]?.poet).toBe('Christopher Marlowe');
  expect(ordered.find((poem) => poem.language === 'ru')?.poet).toBe('Александр Блок');
  const langs = ordered.map((poem) => poem.language);
  expect(langs.indexOf('ru')).toBeGreaterThan(langs.lastIndexOf('en'));
});

it('searches English and Russian, including a Latin poet name', () => {
  expect(filterPoems(POEMS, { search: 'ozymandias' }).map((poem) => poem.id)).toEqual(['en-ozymandias']);
  expect(filterPoems(POEMS, { search: 'парус' }).map((poem) => poem.id)).toEqual(['ru-parus']);
  expect(filterPoems(POEMS, { search: 'pushkin', language: 'ru' }).length).toBeGreaterThan(3);
  expect(filterPoems(POEMS, { search: 'ещё' }).some((poem) => poem.id === 'ru-ya-vas-lyubil')).toBe(true);
  expect(filterPoems(POEMS, { search: 'еще' }).some((poem) => poem.id === 'ru-ya-vas-lyubil')).toBe(true);
});

it('speaks a line per verse and pauses between stanzas', () => {
  const poem = POEMS.find((item) => item.id === 'ru-parus');
  expect(poem).toBeTruthy();
  const lines = spokenLines(poem!);
  expect(lines.map((line) => line.text)[0]).toBe('Белеет парус одинокой');
  expect(lines[0].breakBefore).toBe(false);
  expect(lines[4].breakBefore).toBe(true);
});

it('maps a speech boundary to the word under it', () => {
  const text = 'Look on my works, ye Mighty, and despair!';
  expect(wordIndexAt(text, 0)).toBe(0);
  expect(wordIndexAt(text, text.indexOf('Mighty'))).toBe(5);
});

it('keeps listening preferences inside safe bounds', () => {
  expect(sanitizeLibrary({ rate: 9, follow: false, favorites: ['en-ozymandias', 3] }).rate).toBe(2);
  expect(sanitizeLibrary({ rate: 0 }).rate).toBe(0.5);
  expect(sanitizeLibrary({ favorites: ['en-ozymandias', 3] }).favorites).toEqual(['en-ozymandias']);
});

function fakeClip() {
  let time = 0;
  const duration = 12;
  let playing = false;
  let url = '';
  let onTime = () => {};
  let onError = (_message: string) => {};
  const clip: Clip = {
    load(next) {
      url = next;
    },
    play() {
      playing = true;
    },
    pause() {
      playing = false;
    },
    seek(seconds) {
      time = seconds;
    },
    rate() {},
    get currentTime() {
      return time;
    },
    get duration() {
      return duration;
    },
    onTime(listener) {
      onTime = listener;
    },
    onEnded() {},
    onError(listener) {
      onError = listener;
    },
    onReady(listener) {
      listener(duration);
    },
  };
  return {
    clip,
    get url() {
      return url;
    },
    get time() {
      return time;
    },
    get playing() {
      return playing;
    },
    setTime(next: number) {
      time = next;
      onTime();
    },
    fail() {
      onError('fail');
    },
  };
}

function memoryStore(): KeyValueStore {
  const saved = new Map<string, string>();
  return {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
}

function fakeSpeaker() {
  let current: { text: string; onend: () => void; onboundary: (index: number) => void } | null = null;
  const spoken: string[] = [];
  const speaker: Speaker = {
    speak(text, options) {
      spoken.push(text);
      current = { text, onend: options.onend, onboundary: options.onboundary };
    },
    cancel() {
      current = null;
    },
  };
  return {
    speaker,
    spoken,
    boundary(index: number) {
      current?.onboundary(index);
    },
    end() {
      const finishing = current;
      current = null;
      finishing?.onend();
    },
  };
}

it('plays line by line, highlights a word, and stops when paused', () => {
  const audio = fakeSpeaker();
  const shelf = createPlayer(audio.speaker, memoryStore());
  const poem = POEMS.find((item) => item.id === 'en-sonnet-18')!;
  shelf.play(poem);
  expect(shelf.getSnapshot().status).toBe('playing');
  expect(audio.spoken).toEqual(["Shall I compare thee to a summer's day?"]);
  audio.boundary("Shall I compare thee to a summer's day?".indexOf('compare'));
  expect(shelf.getSnapshot().word).toBe(2);
  shelf.pause();
  audio.end();
  expect(shelf.getSnapshot().status).toBe('paused');
  expect(audio.spoken).toHaveLength(1);
  shelf.resume();
  expect(audio.spoken).toHaveLength(2);
  expect(audio.spoken[1]).toBe(audio.spoken[0]);
});

it('moves to the next poem in the queue when continue is on', () => {
  const audio = fakeSpeaker();
  const shelf = createPlayer(audio.speaker, memoryStore());
  const first = POEMS.find((item) => item.id === 'ru-umom-rossiyu')!;
  const second = POEMS.find((item) => item.id === 'ru-parus')!;
  shelf.play(first, { queue: [first, second] });
  const lines = spokenLines(first);
  for (let i = 0; i < lines.length; i++) audio.end();
  expect(shelf.getSnapshot().poemId).toBe('ru-parus');
  expect(audio.spoken.at(-1)).toBe('Белеет парус одинокой');
});

it('builds English narration text the workflow queues, and no Russian jobs', () => {
  const { jobs, skipped } = englishJobs(POEMS);
  expect(skipped).toEqual([]);
  expect(jobs.map((job) => job.key)).toEqual(POEMS.filter((poem) => poem.language === 'en').map((poem) => poem.id));
  expect(jobs.some((job) => job.key.startsWith('ru-'))).toBe(false);
  for (const poem of POEMS) {
    expect(narrationText(poem)).toBe(sharedNarration(poem));
  }
  const sonnet = POEMS.find((poem) => poem.id === 'en-sonnet-18')!;
  const lines = spokenLines(sonnet).map((line) => line.text);
  const text = narrationText(sonnet);
  expect(lineAtChar(lines, 0)).toBe(0);
  expect(lineAtChar(lines, text.indexOf(lines[1]))).toBe(1);
  const segments = [
    [0, lines[0].length, 0, 1.5],
    [text.indexOf(lines[1]), text.indexOf(lines[1]) + lines[1].length, 1.5, 3],
  ] as const;
  expect(lineStartSec(lines, segments, 1, 0)).toBe(1.5);
  expect(lineAtTime(lines, segments, 1.6, 3)).toBe(1);
  expect(lineAtTime(lines, [], 2, 4)).toBe(Math.floor((2 / 4) * lines.length));
});

it('plays a contributed recording and falls back to the device voice', () => {
  const audio = fakeSpeaker();
  const clip = fakeClip();
  const poem = POEMS.find((item) => item.id === 'en-sonnet-18')!;
  const lines = spokenLines(poem).map((line) => line.text);
  const text = lines.join('\n');
  const second = text.indexOf(lines[1]);
  const shelf = createPlayer(audio.speaker, memoryStore(), {
    clip: clip.clip,
    take: (id) =>
      id === poem.id
        ? {
            url: 'https://example.test/en-sonnet-18.m4a',
            segments: [
              [0, lines[0].length, 0, 1.5],
              [second, second + lines[1].length, 1.5, 3],
            ],
          }
        : null,
  });
  shelf.play(poem);
  expect(audio.spoken).toEqual([]);
  expect(clip.url).toBe('https://example.test/en-sonnet-18.m4a');
  expect(clip.playing).toBe(true);
  expect(clip.time).toBe(0);
  expect(shelf.getSnapshot().source).toBe('recording');
  clip.setTime(1.6);
  expect(shelf.getSnapshot().line).toBe(1);
  expect(shelf.getSnapshot().word).toBe(-1);
  clip.fail();
  expect(audio.spoken[0]).toBe(lines[1]);
  expect(shelf.getSnapshot().source).toBe('device');
});

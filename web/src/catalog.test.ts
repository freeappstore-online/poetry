import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { recordingFor } from './audio/recordings';
import { POEMS, assertCatalog } from './catalog';
import { LANGUAGES } from './catalog/languages';
import { FORMS, POETS, audiblePoems, buildTimeline, formLabel, poetById, poetForPoem } from './catalog/poets';
import { englishJobs, narrationText as sharedNarration } from './lib/narration.mjs';
import { filterPoems, lineAtChar, lineAtTime, lineStartSec, narrationText, spokenLines, wordIndexAt } from './lib/poems';
import { createPlayer, type Clip } from './lib/speech';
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
  let onEnded = () => {};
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
    onEnded(listener) {
      onEnded = listener;
    },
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
    end() {
      playing = false;
      onEnded();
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

it('stays quiet when a poem has no recording', () => {
  const clip = fakeClip();
  const shelf = createPlayer(memoryStore(), { clip: clip.clip, take: () => null });
  const poem = POEMS.find((item) => item.id === 'ru-parus')!;
  shelf.play(poem);
  expect(shelf.getSnapshot().status).toBe('paused');
  expect(shelf.getSnapshot().source).toBeNull();
  expect(shelf.getSnapshot().error).toBe('No recording of this poem yet.');
  expect(clip.playing).toBe(false);
  shelf.pause();
  expect(shelf.getSnapshot().status).toBe('paused');
});

it('moves to the next poem when the recording ends and continue is on', () => {
  const clip = fakeClip();
  const shelf = createPlayer(memoryStore(), {
    clip: clip.clip,
    take: (id) => ({ url: `/audio/${id}.mp3`, segments: [] }),
  });
  const first = POEMS.find((item) => item.id === 'en-sonnet-18')!;
  const second = POEMS.find((item) => item.id === 'en-sonnet-29')!;
  shelf.play(first, { queue: [first, second] });
  expect(clip.url).toBe('/audio/en-sonnet-18.mp3');
  expect(clip.playing).toBe(true);
  clip.end();
  expect(shelf.getSnapshot().poemId).toBe('en-sonnet-29');
  expect(clip.url).toBe('/audio/en-sonnet-29.mp3');
  expect(shelf.getSnapshot().source).toBe('recording');
  expect(shelf.getSnapshot().status).toBe('playing');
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

it('plays a recording and pauses when that file fails', () => {
  const clip = fakeClip();
  const poem = POEMS.find((item) => item.id === 'en-sonnet-18')!;
  const lines = spokenLines(poem).map((line) => line.text);
  const text = lines.join('\n');
  const second = text.indexOf(lines[1]);
  const shelf = createPlayer(memoryStore(), {
    clip: clip.clip,
    take: (id) =>
      id === poem.id
        ? {
            url: '/audio/en-sonnet-18.mp3',
            segments: [
              [0, lines[0].length, 0, 1.5],
              [second, second + lines[1].length, 1.5, 3],
            ],
          }
        : null,
  });
  shelf.play(poem);
  expect(clip.url).toBe('/audio/en-sonnet-18.mp3');
  expect(clip.playing).toBe(true);
  expect(clip.time).toBe(0);
  expect(shelf.getSnapshot().source).toBe('recording');
  clip.setTime(1.6);
  expect(shelf.getSnapshot().line).toBe(1);
  expect(shelf.getSnapshot().word).toBe(-1);
  clip.fail();
  expect(shelf.getSnapshot().status).toBe('paused');
  expect(shelf.getSnapshot().source).toBe('recording');
  expect(shelf.getSnapshot().error).toMatch(/did not play/);
  expect(clip.playing).toBe(false);
});

it('knows every shelf poet and filters a timeline', () => {
  expect(POETS).toHaveLength(16);
  expect(formLabel('pastoral')).toBe('Pastoral');
  const seen = new Set<string>();
  for (const poem of POEMS) {
    const poet = poetForPoem(poem);
    expect(poet).toBeDefined();
    if (poet) seen.add(poet.id);
    for (const tag of poem.tags) expect(FORMS as readonly string[]).toContain(tag);
  }
  expect(seen.size).toBe(POETS.length);
  for (const poet of POETS) expect(seen.has(poet.id)).toBe(true);

  const marlowe = poetById('marlowe');
  expect(marlowe?.movement).toBe('renaissance');
  expect(marlowe?.country).toBe('England');
  expect(marlowe?.birth).toBe(1564);
  const pushkin = poetById('pushkin');
  expect(pushkin?.movement).toBe('golden-age');
  expect(pushkin?.country).toBe('Russia');
  expect(pushkin?.birth).toBe(1799);
  expect(POETS.filter((poet) => poet.country === 'Scotland').map((poet) => poet.id)).toEqual(['burns']);

  const russian = buildTimeline(POEMS, { language: 'ru' });
  expect(russian.some((era) => era.poets.some((item) => item.poet.language === 'en'))).toBe(false);
  expect(russian.some((era) => era.poets.some((item) => item.poet.id === 'pushkin'))).toBe(true);

  const scotland = buildTimeline(POEMS, { country: 'Scotland' });
  expect(scotland.flatMap((era) => era.poets.map((item) => item.poet.id))).toEqual(['burns']);

  const sonnets = buildTimeline(POEMS, { form: 'sonnet' }).flatMap((era) => era.poets.map((item) => item.poet.id));
  expect(sonnets).toContain('shakespeare');
  expect(sonnets).toContain('shelley');
  expect(sonnets).not.toContain('blake');

  expect(
    buildTimeline(POEMS).find((era) => era.era.id === 'romantic')?.poets.map((item) => item.poet.id),
  ).toEqual(['blake', 'burns', 'wordsworth', 'byron', 'shelley', 'poe']);

  const pushkinPoems = buildTimeline(POEMS, { poetId: 'pushkin' })[0]?.poets[0]?.poems ?? [];
  const heard = audiblePoems(pushkinPoems).map((poem) => poem.id);
  expect(heard).toContain('ru-ya-vas-lyubil');
  expect(heard).not.toContain('ru-zimnee-utro');
  const lermontovPoems = buildTimeline(POEMS, { poetId: 'lermontov' })[0]?.poets[0]?.poems ?? [];
  expect(lermontovPoems.map((poem) => poem.id)).toEqual(['ru-parus', 'ru-vyhozhu']);
  expect(audiblePoems(lermontovPoems)).toEqual([]);
});

it('ships a recording for every English poem and only the vendored Russian ones', () => {
  const audioDir = join(dirname(fileURLToPath(import.meta.url)), '../public/audio');
  const russianWithAudio = [
    'ru-ya-vas-lyubil',
    'ru-noch-ulitsa',
    'ru-pamyatnik-pushkin',
    'ru-pamyatnik-derzhavin',
    'ru-chto-v-imeni',
    'ru-poslushayte',
    'ru-rossiya',
    'ru-teni-sizye',
    'ru-umom-rossiyu',
    'ru-shepot',
  ];
  expect(recordingFor('ru-parus')).toBeNull();
  expect(recordingFor('ru-umom-rossiyu')?.generated).toBe(true);
  expect(recordingFor('ru-shepot')?.generated).toBe(true);
  expect(recordingFor('ru-ya-vas-lyubil')?.generated).toBeUndefined();
  for (const poem of POEMS) {
    const credit = recordingFor(poem.id);
    const expected = poem.language === 'en' || russianWithAudio.includes(poem.id);
    if (!expected) {
      expect(credit).toBeNull();
      continue;
    }
    expect(credit?.reader.length).toBeGreaterThan(0);
    const bytes = readFileSync(join(audioDir, `${poem.id}.mp3`));
    const id3 = bytes.subarray(0, 3).toString('latin1') === 'ID3';
    const mpeg = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    expect(id3 || mpeg).toBe(true);
  }
});

it('gives every poem a poet and every poet a poem', () => {
  expect(POETS).toHaveLength(16);
  for (const poem of POEMS) {
    expect(poetForPoem(poem)?.name).toBe(poem.poet);
  }
  for (const poet of POETS) {
    expect(POEMS.some((poem) => poetForPoem(poem)?.id === poet.id)).toBe(true);
  }
});

it('keeps every poem tag inside the known forms', () => {
  const forms = new Set<string>(FORMS);
  for (const poem of POEMS) {
    for (const tag of poem.tags) expect(forms.has(tag)).toBe(true);
  }
  expect(formLabel('pastoral')).toBe('Pastoral');
});

it('records country, movement, and birth for Marlowe, Pushkin, and Burns', () => {
  expect(poetById('marlowe')).toMatchObject({ movement: 'renaissance', country: 'England', birth: 1564 });
  expect(poetById('pushkin')).toMatchObject({ movement: 'golden-age', country: 'Russia', birth: 1799 });
  expect(POETS.filter((poet) => poet.country === 'Scotland').map((poet) => poet.id)).toEqual(['burns']);
});

it('filters the timeline by language, country, and form', () => {
  const russian = buildTimeline(POEMS, { language: 'ru' }).flatMap((era) => era.poets.map((row) => row.poet));
  expect(russian.some((poet) => poet.language === 'en')).toBe(false);
  expect(russian.some((poet) => poet.id === 'pushkin')).toBe(true);

  const scotland = buildTimeline(POEMS, { country: 'Scotland' });
  expect(scotland.flatMap((era) => era.poets.map((row) => row.poet.id))).toEqual(['burns']);
  expect(scotland.every((era) => era.poets.length > 0)).toBe(true);

  const sonnets = buildTimeline(POEMS, { form: 'sonnet' }).flatMap((era) => era.poets.map((row) => row.poet.id));
  expect(sonnets).toContain('shakespeare');
  expect(sonnets).toContain('shelley');
  expect(sonnets).not.toContain('blake');
});

it('orders romantic poets by birth', () => {
  const romantic = buildTimeline(POEMS, { movement: 'romantic' });
  expect(romantic.flatMap((era) => era.poets.map((row) => row.poet.name))).toEqual([
    'William Blake',
    'Robert Burns',
    'William Wordsworth',
    'George Gordon Byron',
    'Percy Bysshe Shelley',
    'Edgar Allan Poe',
  ]);
});

it('keeps only poems that have a recording', () => {
  const pushkin = POEMS.filter((poem) => poetForPoem(poem)?.id === 'pushkin');
  const audible = audiblePoems(pushkin).map((poem) => poem.id);
  expect(audible).toContain('ru-ya-vas-lyubil');
  expect(audible).not.toContain('ru-zimnee-utro');
  expect(audiblePoems(POEMS).map((poem) => poem.id)).not.toContain('ru-parus');

  const lermontov = POEMS.filter((poem) => poetForPoem(poem)?.id === 'lermontov');
  expect(audiblePoems(lermontov)).toEqual([]);
});

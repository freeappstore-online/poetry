import type { Poem, SpokenLine } from '../catalog/types';
import { languageByCode } from '../catalog/languages';

export type PoemSort = 'title' | 'poet' | 'year';

export function fold(value: string): string {
  return value.toLocaleLowerCase().replace(/ё/g, 'е');
}

export function spokenLines(poem: Poem): SpokenLine[] {
  const lines: SpokenLine[] = [];
  poem.stanzas.forEach((stanza, stanzaIndex) => {
    let first = true;
    for (const raw of stanza) {
      const text = raw.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      lines.push({ text, stanza: stanzaIndex, breakBefore: stanzaIndex > 0 && first });
      first = false;
    }
  });
  return lines;
}

/** Text a community narration job speaks, and the text segment timings are offsets into. */
export function narrationText(poem: Poem): string {
  return spokenLines(poem).map((line) => line.text).join('\n');
}

export type NarrationSegment = readonly [number, number, number, number];

/** Line whose text contains `charIndex` in `narrationText`. */
export function lineAtChar(lines: readonly string[], charIndex: number): number {
  let cursor = 0;
  for (let i = 0; i < lines.length; i++) {
    const end = cursor + lines[i].length;
    if (charIndex < end || i === lines.length - 1) return i;
    cursor = end + 1;
  }
  return 0;
}

/** Playback position where `line` starts. Segments are `[charStart, charEnd, startSec, endSec]`. */
export function lineStartSec(
  lines: readonly string[],
  segments: readonly NarrationSegment[],
  line: number,
  duration: number,
): number {
  if (lines.length === 0) return 0;
  const index = Math.min(Math.max(line, 0), lines.length - 1);
  let cursor = 0;
  let charStart = 0;
  for (let i = 0; i < lines.length; i++) {
    if (i === index) {
      charStart = cursor;
      break;
    }
    cursor += lines[i].length + 1;
  }
  const covering = segments.find((segment) => charStart >= segment[0] && charStart < segment[1]);
  if (covering) {
    // A segment is a sentence and may span several lines: place the line by its share of the text.
    const [from, to, start, end] = covering;
    return start + ((charStart - from) / (to - from)) * (end - start);
  }
  const upcoming = segments.find((segment) => segment[0] >= charStart);
  if (upcoming) return upcoming[2];
  if (segments.length > 0) return segments[segments.length - 1][2];
  if (duration > 0) return (duration * index) / lines.length;
  return 0;
}

/** Line being heard at `seconds`. Without timings, the duration is split evenly across lines. */
export function lineAtTime(
  lines: readonly string[],
  segments: readonly NarrationSegment[],
  seconds: number,
  duration: number,
): number {
  if (lines.length === 0) return 0;
  const current = [...segments].reverse().find((segment) => seconds >= segment[2]);
  if (current) {
    const [from, to, start, end] = current;
    const share = end > start ? Math.min(1, (seconds - start) / (end - start)) : 0;
    // Stay inside the segment: its last character, not the newline after it.
    return lineAtChar(lines, Math.min(to - 1, from + share * (to - from)));
  }
  if (duration > 0) return Math.min(lines.length - 1, Math.floor((seconds / duration) * lines.length));
  return 0;
}

export function lineCount(poem: Poem): number {
  return spokenLines(poem).length;
}

export function firstLine(poem: Poem): string {
  return spokenLines(poem)[0]?.text ?? '';
}

/** Word running through `charIndex`, for a speech boundary event. */
export function wordIndexAt(text: string, charIndex: number): number {
  const words = [...text.matchAll(/\S+/g)];
  if (words.length === 0) return -1;
  for (let i = 0; i < words.length; i++) {
    const start = words[i].index ?? 0;
    if (charIndex <= start + words[i][0].length) return i;
  }
  return words.length - 1;
}

export function poemHaystack(poem: Poem): string {
  return fold([poem.title, poem.poet, poem.poetLatin ?? '', firstLine(poem), ...poem.tags].join('\n'));
}

export function filterPoems(
  poems: Poem[],
  query: { search?: string; language?: string; sort?: PoemSort },
): Poem[] {
  const search = fold(query.search?.trim() ?? '');
  const language = query.language ?? '';
  let rows = poems.filter((poem) => {
    if (language && poem.language !== language) return false;
    if (search && !poemHaystack(poem).includes(search)) return false;
    return true;
  });
  const sort = query.sort ?? 'poet';
  rows = [...rows].sort((a, b) => {
    if (sort === 'year') return a.year - b.year || a.title.localeCompare(b.title, a.language);
    if (sort === 'title') return a.title.localeCompare(b.title, a.language) || a.poet.localeCompare(b.poet, a.language);
    const lang = a.language.localeCompare(b.language);
    if (lang) return lang;
    return a.poet.localeCompare(b.poet, a.language) || a.title.localeCompare(b.title, a.language);
  });
  return rows;
}

export function languageLabel(code: string): string {
  return languageByCode(code)?.nativeName ?? code;
}

export function readPath(id: string): string {
  return `/read/${id}`;
}

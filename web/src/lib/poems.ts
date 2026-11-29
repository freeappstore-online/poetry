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

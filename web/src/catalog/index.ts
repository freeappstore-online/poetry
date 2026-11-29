import type { Poem } from './types';
import { languageByCode } from './languages';
import en from './en.json';
import ru from './ru.json';

function asPoems(rows: unknown, file: string): Poem[] {
  if (!Array.isArray(rows)) throw new Error(`${file} is not a poem list`);
  return rows as Poem[];
}

/** Every poem shipped with the app, in catalog order. */
export const POEMS: Poem[] = [...asPoems(en, 'en.json'), ...asPoems(ru, 'ru.json')];

const byId = new Map(POEMS.map((poem) => [poem.id, poem]));

export function poemById(id: string): Poem | undefined {
  return byId.get(id);
}

export function assertCatalog(poems: Poem[] = POEMS): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const poem of poems) {
    if (!/^[\p{L}\p{N}-]+$/u.test(poem.id)) problems.push(`${poem.id}: id has unexpected characters`);
    if (seen.has(poem.id)) problems.push(`${poem.id}: duplicate id`);
    seen.add(poem.id);
    if (!languageByCode(poem.language)) problems.push(`${poem.id}: unknown language ${poem.language}`);
    if (!poem.title.trim() || !poem.poet.trim()) problems.push(`${poem.id}: missing title or poet`);
    const lines = poem.stanzas.flat().map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) problems.push(`${poem.id}: no lines`);
  }
  return problems;
}

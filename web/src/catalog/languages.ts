import type { Language } from './types';

/**
 * Languages on the shelf. English and Russian ship first.
 * Another language is a new entry plus `catalog/<code>.json`
 * imported from `catalog/index.ts`.
 */
export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English', nativeName: 'English', speech: 'en', dir: 'ltr' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', speech: 'ru-RU', dir: 'ltr' },
];

const byCode = new Map(LANGUAGES.map((language) => [language.code, language]));

export function languageByCode(code: string): Language | undefined {
  return byCode.get(code);
}

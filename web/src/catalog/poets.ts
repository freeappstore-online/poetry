import { recordingFor } from '../audio/recordings';
import type { Poem } from './types';

export interface Poet {
  id: string;
  /** Exact `poem.poet` string. */
  name: string;
  nameLatin?: string;
  language: 'en' | 'ru';
  country: 'England' | 'Scotland' | 'United States' | 'Russia';
  birth: number;
  death: number;
  movement: 'renaissance' | 'classicism' | 'romantic' | 'golden-age' | 'nineteenth' | 'silver-age' | 'futurism';
}

export interface Era {
  id: Poet['movement'];
  label: string;
  start: number;
  end: number;
}

export const ERAS: Era[] = [
  { id: 'renaissance', label: 'Renaissance', start: 1550, end: 1620 },
  { id: 'classicism', label: 'Classicism', start: 1740, end: 1820 },
  { id: 'romantic', label: 'Romantic', start: 1750, end: 1850 },
  { id: 'golden-age', label: 'Golden Age', start: 1790, end: 1892 },
  { id: 'nineteenth', label: '19th century', start: 1830, end: 1891 },
  { id: 'silver-age', label: 'Silver Age', start: 1880, end: 1925 },
  { id: 'futurism', label: 'Futurism', start: 1890, end: 1930 },
];

export const COUNTRIES = ['England', 'Scotland', 'United States', 'Russia'] as const;
export const FORMS = ['sonnet', 'lyric', 'song', 'ballad', 'narrative', 'pastoral'] as const;

export const POETS: Poet[] = [
  {
    id: 'marlowe',
    name: 'Christopher Marlowe',
    language: 'en',
    country: 'England',
    birth: 1564,
    death: 1593,
    movement: 'renaissance',
  },
  {
    id: 'shakespeare',
    name: 'William Shakespeare',
    language: 'en',
    country: 'England',
    birth: 1564,
    death: 1616,
    movement: 'renaissance',
  },
  {
    id: 'derzhavin',
    name: 'Гавриил Державин',
    nameLatin: 'Gavrila Derzhavin',
    language: 'ru',
    country: 'Russia',
    birth: 1743,
    death: 1816,
    movement: 'classicism',
  },
  {
    id: 'blake',
    name: 'William Blake',
    language: 'en',
    country: 'England',
    birth: 1757,
    death: 1827,
    movement: 'romantic',
  },
  {
    id: 'burns',
    name: 'Robert Burns',
    language: 'en',
    country: 'Scotland',
    birth: 1759,
    death: 1796,
    movement: 'romantic',
  },
  {
    id: 'wordsworth',
    name: 'William Wordsworth',
    language: 'en',
    country: 'England',
    birth: 1770,
    death: 1850,
    movement: 'romantic',
  },
  {
    id: 'byron',
    name: 'George Gordon Byron',
    language: 'en',
    country: 'England',
    birth: 1788,
    death: 1824,
    movement: 'romantic',
  },
  {
    id: 'shelley',
    name: 'Percy Bysshe Shelley',
    language: 'en',
    country: 'England',
    birth: 1792,
    death: 1822,
    movement: 'romantic',
  },
  {
    id: 'pushkin',
    name: 'Александр Пушкин',
    nameLatin: 'Alexander Pushkin',
    language: 'ru',
    country: 'Russia',
    birth: 1799,
    death: 1837,
    movement: 'golden-age',
  },
  {
    id: 'tyutchev',
    name: 'Фёдор Тютчев',
    nameLatin: 'Fyodor Tyutchev',
    language: 'ru',
    country: 'Russia',
    birth: 1803,
    death: 1873,
    movement: 'golden-age',
  },
  {
    id: 'poe',
    name: 'Edgar Allan Poe',
    language: 'en',
    country: 'United States',
    birth: 1809,
    death: 1849,
    movement: 'romantic',
  },
  {
    id: 'lermontov',
    name: 'Михаил Лермонтов',
    nameLatin: 'Mikhail Lermontov',
    language: 'ru',
    country: 'Russia',
    birth: 1814,
    death: 1841,
    movement: 'golden-age',
  },
  {
    id: 'fet',
    name: 'Афанасий Фет',
    nameLatin: 'Afanasy Fet',
    language: 'ru',
    country: 'Russia',
    birth: 1820,
    death: 1892,
    movement: 'golden-age',
  },
  {
    id: 'dickinson',
    name: 'Emily Dickinson',
    language: 'en',
    country: 'United States',
    birth: 1830,
    death: 1886,
    movement: 'nineteenth',
  },
  {
    id: 'blok',
    name: 'Александр Блок',
    nameLatin: 'Alexander Blok',
    language: 'ru',
    country: 'Russia',
    birth: 1880,
    death: 1921,
    movement: 'silver-age',
  },
  {
    id: 'mayakovsky',
    name: 'Владимир Маяковский',
    nameLatin: 'Vladimir Mayakovsky',
    language: 'ru',
    country: 'Russia',
    birth: 1893,
    death: 1930,
    movement: 'futurism',
  },
];

export interface TimelineQuery {
  language?: string;
  country?: string;
  form?: string;
  movement?: string;
  poetId?: string;
}

export interface TimelinePoet {
  poet: Poet;
  poems: Poem[];
}

export interface TimelineEra {
  era: Era;
  poets: TimelinePoet[];
}

export function poetForPoem(poem: Poem): Poet | undefined {
  return POETS.find((poet) => poet.name === poem.poet && poet.language === poem.language);
}

export function poetById(id: string): Poet | undefined {
  return POETS.find((poet) => poet.id === id);
}

export function formLabel(form: string): string {
  return form.charAt(0).toUpperCase() + form.slice(1);
}

export function buildTimeline(poems: Poem[], query?: TimelineQuery): TimelineEra[] {
  const filter = query ?? {};
  const timeline: TimelineEra[] = [];
  for (const era of ERAS) {
    const rows: TimelinePoet[] = [];
    for (const poet of POETS) {
      if (poet.movement !== era.id) continue;
      if (filter.language && poet.language !== filter.language) continue;
      if (filter.country && poet.country !== filter.country) continue;
      if (filter.movement && poet.movement !== filter.movement) continue;
      if (filter.poetId && poet.id !== filter.poetId) continue;
      const own = poems.filter((poem) => {
        if (poetForPoem(poem)?.id !== poet.id) return false;
        if (filter.form && !poem.tags.includes(filter.form)) return false;
        return true;
      });
      if (own.length === 0) continue;
      rows.push({ poet, poems: own });
    }
    rows.sort((a, b) => a.poet.birth - b.poet.birth || a.poet.name.localeCompare(b.poet.name));
    if (rows.length > 0) timeline.push({ era, poets: rows });
  }
  return timeline;
}

export function audiblePoems(poems: Poem[]): Poem[] {
  return poems.filter((poem) => recordingFor(poem.id) !== null);
}

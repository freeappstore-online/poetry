/** One language the shelf can hold. Add a code here, then a catalog JSON file. */
export interface Language {
  /** BCP 47 primary code, also the catalog file name (`en`, `ru`). */
  code: string;
  /** English name, used in the interface. */
  name: string;
  /** Name in the language itself, used on the language chip. */
  nativeName: string;
  /** Locale passed to the device voice. */
  speech: string;
  dir: 'ltr' | 'rtl';
}

export interface Poem {
  id: string;
  title: string;
  poet: string;
  /** Latin-script name so a search for "Pushkin" finds Пушкин. */
  poetLatin?: string;
  year: number;
  /** Matches a `Language.code`. */
  language: string;
  tags: string[];
  /** Verses. A blank between stanzas is a short pause while listening. */
  stanzas: string[][];
}

export interface SpokenLine {
  text: string;
  stanza: number;
  /** Pause before this line. True for the first line of every stanza after the first. */
  breakBefore: boolean;
}

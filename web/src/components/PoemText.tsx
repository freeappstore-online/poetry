import { type ReactNode } from 'react';
import { spokenLines } from '../lib/poems';
import { languageByCode } from '../catalog/languages';
import type { Poem } from '../catalog/types';

export function PoemText({
  poem,
  activeLine,
  activeWord,
  onSeek,
}: {
  poem: Poem;
  /** Line being read, or -1 when nothing in this poem is current. */
  activeLine: number;
  activeWord: number;
  onSeek?: (line: number) => void;
}) {
  const lines = spokenLines(poem);
  let cursor = 0;
  return (
    <div className="poem-text" lang={poem.language} dir={languageByCode(poem.language)?.dir ?? 'ltr'}>
      {poem.stanzas.map((stanza, stanzaIndex) => (
        <p key={stanzaIndex} className="poem-stanza">
          {stanza.map((raw) => {
            const text = raw.replace(/\s+/g, ' ').trim();
            if (!text) return null;
            const lineIndex = cursor++;
            const on = lineIndex === activeLine;
            const words = [...text.matchAll(/\S+/g)];
            return (
              <span
                key={lineIndex}
                className="poem-line"
                data-on={on ? 'true' : 'false'}
                data-line={lineIndex}
              >
                {onSeek ? (
                  <button
                    type="button"
                    className="poem-line-button"
                    onClick={() => onSeek(lineIndex)}
                    aria-current={on ? 'true' : undefined}
                    aria-label={`Line ${lineIndex + 1}: ${text}`}
                  >
                    <LineWords text={text} words={words} active={on} activeWord={activeWord} />
                  </button>
                ) : (
                  <LineWords text={text} words={words} active={on} activeWord={activeWord} />
                )}
              </span>
            );
          })}
        </p>
      ))}
      <span className="sr-only">{lines.length} lines</span>
    </div>
  );
}

function LineWords({
  text,
  words,
  active,
  activeWord,
}: {
  text: string;
  words: RegExpMatchArray[];
  active: boolean;
  activeWord: number;
}) {
  if (words.length === 0) return text;
  const nodes: ReactNode[] = [];
  let last = 0;
  words.forEach((word, index) => {
    const start = word.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    const marked = active && (activeWord < 0 || activeWord === index);
    nodes.push(
      <span key={index} className="poem-word" data-on={marked ? 'true' : 'false'}>
        {word[0]}
      </span>,
    );
    last = start + word[0].length;
  });
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}
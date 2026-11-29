import { useEffect, useMemo, useState } from 'react';
import { useSyncExternalStore } from 'react';
import { EmptyState, PageHeader } from '@freeappstore/sdk/ui';
import { POEMS } from '../catalog';
import { LANGUAGES } from '../catalog/languages';
import { filterPoems, firstLine, languageLabel, readPath, type PoemSort } from '../lib/poems';
import { player } from '../lib/speech';
import { AppLink } from '../components/Link';
import { BookmarkIcon, ClearIcon, PauseIcon, PlayIcon } from '../components/icons';
import type { Poem } from '../catalog/types';

export function CatalogPage() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const [search, setSearch] = useState('');
  const [language, setLanguage] = useState('');
  const [sort, setSort] = useState<PoemSort>('poet');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      event.preventDefault();
      document.getElementById('poem-search')?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const poems = useMemo(
    () => filterPoems(POEMS, { search, language, sort }),
    [search, language, sort],
  );
  const continuePoem = state.progressPoemId ? POEMS.find((poem) => poem.id === state.progressPoemId) : undefined;

  return (
    <div className="screen">
      <PageHeader
        title="Poems"
        description="Read along, or play the recording. English poems have a public-domain reading. Russian poems are text until a recording is added."
      />

      {continuePoem && state.progressLine > 0 && (
        <AppLink href={readPath(continuePoem.id)} className="continue-card">
          <span className="continue-kicker">Continue</span>
          <span className="continue-title" lang={continuePoem.language}>{continuePoem.title}</span>
          <span className="continue-sub">
            {continuePoem.poet} · line {state.progressLine + 1}
          </span>
        </AppLink>
      )}

      <div className="toolbar">
        <label className="search-label" htmlFor="poem-search">
          Search poems
        </label>
        <input
          id="poem-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Title, poet, or a line"
          className="search-input"
          type="search"
        />
        <div className="chip-row" role="group" aria-label="Language">
          <Chip pressed={language === ''} onClick={() => setLanguage('')}>
            All
          </Chip>
          {LANGUAGES.map((item) => (
            <Chip key={item.code} pressed={language === item.code} onClick={() => setLanguage(item.code)}>
              {item.nativeName}
            </Chip>
          ))}
        </div>
        <label className="sort-label" htmlFor="poem-sort">
          Sort
          <select
            id="poem-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as PoemSort)}
          >
            <option value="poet">Poet</option>
            <option value="title">Title</option>
            <option value="year">Year</option>
          </select>
        </label>
      </div>

      <p className="result-count" aria-live="polite">
        {poems.length} {poems.length === 1 ? 'poem' : 'poems'}
      </p>

      {poems.length === 0 ? (
        <EmptyState
          title="Nothing matches"
          message="Try another language, or search for a poet."
          action={
            <button
              type="button"
              className="icon-button"
              aria-label="Clear filters"
              onClick={() => {
                setSearch('');
                setLanguage('');
              }}
            >
              <ClearIcon />
            </button>
          }
        />
      ) : (
        <ul className="poem-list">
          {poems.map((poem) => (
            <PoemRow key={poem.id} poem={poem} queue={poems} favorite={state.favorites.includes(poem.id)} playing={state.poemId === poem.id && state.status === 'playing'} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

function PoemRow({
  poem,
  queue,
  favorite,
  playing,
}: {
  poem: Poem;
  queue: Poem[];
  favorite: boolean;
  playing: boolean;
}) {
  return (
    <li className="poem-row">
      <AppLink href={readPath(poem.id)} className="poem-row-main">
        <span className="poem-row-title" lang={poem.language}>{poem.title}</span>
        <span className="poem-row-meta">
          {poem.poet} · {poem.year} · {languageLabel(poem.language)}
        </span>
        <span className="poem-row-line">{firstLine(poem)}</span>
      </AppLink>
      <div className="poem-row-actions">
        <button
          type="button"
          className="play-button"
          aria-label={playing ? `Pause ${poem.title}` : `Play ${poem.title}`}
          aria-pressed={playing}
          onClick={() => player.toggle(poem, queue)}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          type="button"
          className="icon-button"
          aria-pressed={favorite}
          aria-label={favorite ? `Remove ${poem.title} from library` : `Save ${poem.title} to library`}
          onClick={() => player.toggleFavorite(poem.id)}
        >
          <BookmarkIcon filled={favorite} />
        </button>
      </div>
    </li>
  );
}

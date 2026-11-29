import { useEffect, useMemo, useState } from 'react';
import { useSyncExternalStore } from 'react';
import { useDocumentTitle } from '@freeappstore/sdk/ui';
import { POEMS } from '../catalog';
import { LANGUAGES } from '../catalog/languages';
import { filterPoems, readPath, type PoemSort } from '../lib/poems';
import { player } from '../lib/speech';
import { AppLink } from '../components/Link';
import { PoemCard } from '../components/PoemCard';
import { TopBar } from '../components/TopBar';
import { ClearIcon } from '../components/icons';

export function CatalogPage() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const [search, setSearch] = useState('');
  const [language, setLanguage] = useState('');
  const [sort, setSort] = useState<PoemSort>('poet');
  useDocumentTitle('Poetry');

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
  const filtering = Boolean(search || language);

  return (
    <>
      <TopBar />
      <main className="screen" id="content">
        {continuePoem && state.progressLine > 0 ? (
          <section className="shelf" aria-labelledby="continue-heading">
            <h2 id="continue-heading" className="kicker">Continue</h2>
            <AppLink href={readPath(continuePoem.id)} className="continue-card">
              <span className="continue-title" lang={continuePoem.language}>{continuePoem.title}</span>
              <span className="continue-sub">
                {continuePoem.poet} · line {state.progressLine + 1}
              </span>
            </AppLink>
          </section>
        ) : null}

        <section className="hero">
          <h1 className="hero-title">
            Poems to read
            <br />
            <em>and hear.</em>
          </h1>
          <p className="hero-sub">
            English poems have a public-domain reading. Russian poems are text until a recording is added.
          </p>
          <div className="filters">
            <input
              id="poem-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Title, poet, or a line"
              aria-label="Search poems"
              className="search-input"
              type="search"
            />
            <label className="sort-label" htmlFor="poem-sort">
              <span className="sr-only">Sort</span>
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
        </section>

        <h2 className="kicker">
          {filtering ? `${poems.length} ${poems.length === 1 ? 'poem' : 'poems'}` : 'All poems'}
        </h2>
        {poems.length === 0 ? (
          <div className="empty">
            <p>Nothing matches. Try another language, or search for a poet.</p>
            <button
              type="button"
              className="tap"
              aria-label="Clear filters"
              onClick={() => {
                setSearch('');
                setLanguage('');
              }}
            >
              <ClearIcon />
            </button>
          </div>
        ) : (
          <ul className="poem-list">
            {poems.map((poem) => (
              <PoemCard
                key={poem.id}
                poem={poem}
                queue={poems}
                favorite={state.favorites.includes(poem.id)}
                playing={state.poemId === poem.id && state.status === 'playing'}
              />
            ))}
          </ul>
        )}
      </main>
    </>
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

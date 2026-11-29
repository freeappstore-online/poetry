import { useSyncExternalStore } from 'react';
import { EmptyState, PageHeader } from '@freeappstore/sdk/ui';
import { poemById } from '../catalog';
import { languageLabel, readPath } from '../lib/poems';
import { player } from '../lib/speech';
import { AppLink } from '../components/Link';
import type { Poem } from '../catalog/types';

export function LibraryPage() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const favorites = idsToPoems(state.favorites);
  const recent = idsToPoems(state.recent).filter((poem) => !state.favorites.includes(poem.id));
  const progress = state.progressPoemId ? poemById(state.progressPoemId) : undefined;
  const empty = favorites.length === 0 && recent.length === 0 && !progress;
  const showRecent = recent.length > 0;

  return (
    <div className="screen">
      <PageHeader
        title="Library"
        description="Saved poems and what you opened last stay on this device."
      />
      {empty ? (
        <EmptyState title="Nothing saved yet" message="Open a poem and tap the bookmark. It stays on this device." />
      ) : (
        <div>
          {progress ? (
            <section className="library-section">
              <h2>Continue</h2>
              <PoemLink poem={progress} detail={`Line ${state.progressLine + 1}`} />
            </section>
          ) : null}
          <section className="library-section">
            <h2>Saved</h2>
            {favorites.length === 0 ? (
              <p className="quiet">No saved poems yet.</p>
            ) : (
              <ul className="link-list">
                {favorites.map((poem) => (
                  <li key={poem.id}>
                    <PoemLink poem={poem} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          {showRecent ? (
            <section className="library-section">
              <h2>Recent</h2>
              <ul className="link-list">
                {recent.map((poem) => (
                  <li key={poem.id}>
                    <PoemLink poem={poem} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

function idsToPoems(ids: string[]): Poem[] {
  return ids.flatMap((id) => {
    const poem = poemById(id);
    return poem ? [poem] : [];
  });
}

function PoemLink({ poem, detail }: { poem: Poem; detail?: string }) {
  const meta = detail
    ? `${poem.poet} · ${languageLabel(poem.language)} · ${detail}`
    : `${poem.poet} · ${languageLabel(poem.language)}`;
  return (
    <AppLink href={readPath(poem.id)} className="library-link">
      <span className="poem-row-title" lang={poem.language}>{poem.title}</span>
      <span className="poem-row-meta">{meta}</span>
    </AppLink>
  );
}

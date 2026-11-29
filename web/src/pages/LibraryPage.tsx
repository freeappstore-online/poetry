import { useSyncExternalStore } from 'react';
import { useDocumentTitle } from '@freeappstore/sdk/ui';
import { poemById } from '../catalog';
import { player } from '../lib/speech';
import { PoemCard } from '../components/PoemCard';
import { TopBar } from '../components/TopBar';
import type { Poem } from '../catalog/types';

export function LibraryPage() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const favorites = idsToPoems(state.favorites);
  const recent = idsToPoems(state.recent).filter((poem) => !state.favorites.includes(poem.id));
  const progress = state.progressPoemId ? poemById(state.progressPoemId) : undefined;
  const empty = favorites.length === 0 && recent.length === 0 && !progress;
  useDocumentTitle('Library — Poetry');

  return (
    <>
      <TopBar title="Library" />
      <main className="screen" id="content">
        {empty ? (
          <p className="quiet">Nothing saved yet. Open a poem and tap the bookmark. It stays on this device.</p>
        ) : (
          <div>
            {progress ? (
              <section className="library-section">
                <h2 className="kicker">Continue</h2>
                <ul className="poem-list">
                  <PoemCard
                    poem={progress}
                    favorite={state.favorites.includes(progress.id)}
                    playing={state.poemId === progress.id && state.status === 'playing'}
                  />
                </ul>
              </section>
            ) : null}
            <section className="library-section">
              <h2 className="kicker">Saved</h2>
              {favorites.length === 0 ? (
                <p className="quiet">No saved poems yet.</p>
              ) : (
                <ul className="poem-list">
                  {favorites.map((poem) => (
                    <PoemCard
                      key={poem.id}
                      poem={poem}
                      queue={favorites}
                      favorite
                      playing={state.poemId === poem.id && state.status === 'playing'}
                    />
                  ))}
                </ul>
              )}
            </section>
            {recent.length > 0 ? (
              <section className="library-section">
                <h2 className="kicker">Recent</h2>
                <ul className="poem-list">
                  {recent.map((poem) => (
                    <PoemCard
                      key={poem.id}
                      poem={poem}
                      queue={recent}
                      favorite={false}
                      playing={state.poemId === poem.id && state.status === 'playing'}
                    />
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </main>
    </>
  );
}

function idsToPoems(ids: string[]): Poem[] {
  return ids.flatMap((id) => {
    const poem = poemById(id);
    return poem ? [poem] : [];
  });
}

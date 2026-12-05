import { useContext, useEffect, useRef, useState } from 'react';
import { useSyncExternalStore } from 'react';
import { useDocumentTitle } from '@freeappstore/sdk/ui';
import { POEMS, poemById } from '../catalog';
import { recordingFor } from '../audio/recordings';
import { languageByCode } from '../catalog/languages';
import { filterPoems, readPath } from '../lib/poems';
import { player } from '../lib/speech';
import { NavigateContext } from '../components/navigate';
import { PoemText } from '../components/PoemText';
import { TopBar } from '../components/TopBar';
import { BookmarkIcon, FollowIcon, PauseIcon, PlayIcon, ResumeIcon } from '../components/icons';
import { ReadingContribution } from '../components/HumanReadings';

export function ReaderPage({ id }: { id: string }) {
  const poem = poemById(id);
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const [suspended, setSuspended] = useState(false);
  useDocumentTitle(poem ? `${poem.title} — Poetry` : 'Poem not found — Poetry');

  const navigate = useContext(NavigateContext);
  const lastPlaying = useRef(state.poemId);

  useEffect(() => {
    if (poem) player.remember(poem.id);
  }, [poem]);

  // Follow the player to the next poem, but only from the poem it was playing.
  useEffect(() => {
    if (!state.poemId) return;
    const previous = lastPlaying.current;
    lastPlaying.current = state.poemId;
    if (poem && previous === poem.id && state.poemId !== poem.id) navigate(readPath(state.poemId));
  }, [state.poemId, poem, navigate]);

  useEffect(() => {
    const line = document.querySelector(`[data-line="${state.line}"]`);
    if (!poem || state.poemId !== poem.id || !state.follow || suspended || state.status === 'idle') return;
    line?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [poem, state.line, state.poemId, state.follow, state.status, suspended]);

  if (!poem) {
    return (
      <>
        <TopBar title="Poem not found" />
        <main className="screen" id="content">
          <p className="quiet">That poem is not on this shelf.</p>
        </main>
      </>
    );
  }

  const language = languageByCode(poem.language);
  const recording = state.poemId === poem.id && state.credit ? state.credit : recordingFor(poem.id);
  const playingHere = state.poemId === poem.id && state.status === 'playing';
  const saved = state.favorites.includes(poem.id);
  const resumeLine = state.progressPoemId === poem.id ? state.progressLine : 0;
  const queue = filterPoems(POEMS, { language: poem.language, sort: 'poet' });
  const activeLine = state.poemId === poem.id ? state.line : -1;
  const activeWord = state.poemId === poem.id ? state.word : -1;

  return (
    <div
      className="reader-screen"
      onWheel={() => {
        if (state.follow) setSuspended(true);
      }}
      onTouchStart={() => {
        if (state.follow) setSuspended(true);
      }}
    >
      <TopBar
        title={poem.title}
        subtitle={`${poem.poet} · ${poem.year}${language ? ` · ${language.name}` : ''}`}
        lang={poem.language}
        actions={
          <>
            <button
              type="button"
              className="tap-play"
              aria-label={playingHere ? 'Pause' : 'Play'}
              aria-pressed={playingHere}
              onClick={() => player.toggle(poem, queue)}
            >
              {playingHere ? <PauseIcon /> : <PlayIcon />}
            </button>
            <button
              type="button"
              className="tap"
              aria-pressed={saved}
              aria-label={saved ? 'Remove from library' : 'Save to library'}
              onClick={() => player.toggleFavorite(poem.id)}
            >
              <BookmarkIcon filled={saved} />
            </button>
            {resumeLine > 0 && !playingHere && recording?.generated ? (
              <button
                type="button"
                className="tap"
                aria-label={`Resume from line ${resumeLine + 1}`}
                onClick={() => player.play(poem, { fromLine: resumeLine, queue })}
              >
                <ResumeIcon />
              </button>
            ) : null}
            {suspended && state.follow && state.poemId === poem.id && state.status === 'playing' ? (
              <button type="button" className="tap" aria-label="Follow the audio" onClick={() => setSuspended(false)}>
                <FollowIcon />
              </button>
            ) : null}
          </>
        }
      />
      <main className="screen" id="content">
        <p className="quiet">
          {recording
            ? recording.generated
              ? `Generated reading, ${recording.reader}.`
              : `Read by ${recording.reader}.`
            : 'No recording of this poem yet.'}
        </p>
        {recording && !recording.generated && <p className="quiet">Community reading · <a href={recording.source}>CC BY 4.0</a>. Line highlighting and line seeking are unavailable for this recording.</p>}
        <PoemText
          poem={poem}
          activeLine={activeLine}
          activeWord={activeWord}
          onSeek={recording && !recording.generated ? undefined : (line) => {
            if (state.poemId !== poem.id) player.play(poem, { fromLine: line, queue });
            else player.seekLine(line);
          }}
        />
        <ReadingContribution key={poem.id} poem={poem} />
      </main>
    </div>
  );
}

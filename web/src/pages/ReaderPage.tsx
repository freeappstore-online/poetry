import { useEffect, useState } from 'react';
import { useSyncExternalStore } from 'react';
import { PageHeader, useDocumentTitle } from '@freeappstore/sdk/ui';
import { POEMS, poemById } from '../catalog';
import { recordingFor } from '../audio/recordings';
import { languageByCode } from '../catalog/languages';
import { filterPoems, lineCount } from '../lib/poems';
import { player } from '../lib/speech';
import { PoemText } from '../components/PoemText';
import { AppLink } from '../components/Link';
import { BookmarkIcon, FollowIcon, PauseIcon, PlayIcon, ResumeIcon, SkipIcon } from '../components/icons';

export function ReaderPage({ id }: { id: string }) {
  const poem = poemById(id);
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const [suspended, setSuspended] = useState(false);
  useDocumentTitle(poem ? `${poem.title} — Poetry` : 'Poem not found — Poetry');

  useEffect(() => {
    if (poem) player.remember(poem.id);
  }, [poem]);

  useEffect(() => {
    const line = document.querySelector(`[data-line="${state.line}"]`);
    if (!poem || state.poemId !== poem.id || !state.follow || suspended || state.status === 'idle') return;
    line?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [poem, state.line, state.poemId, state.follow, state.status, suspended]);

  if (!poem) {
    return (
      <div className="screen">
        <PageHeader title="Poem not found" description="That poem is not on this shelf." />
        <AppLink href="/" className="icon-button" aria-label="Back to poems">
          <SkipIcon dir="back" />
        </AppLink>
      </div>
    );
  }

  const language = languageByCode(poem.language);
  const recording = recordingFor(poem.id);
  const playingHere = state.poemId === poem.id && state.status === 'playing';
  const saved = state.favorites.includes(poem.id);
  const resumeLine = state.progressPoemId === poem.id ? state.progressLine : 0;
  const queue = filterPoems(POEMS, { language: poem.language, sort: 'poet' });
  const activeLine = state.poemId === poem.id ? state.line : -1;
  const activeWord = state.poemId === poem.id ? state.word : -1;

  return (
    <div
      className="screen"
      onWheel={() => {
        if (state.follow) setSuspended(true);
      }}
      onTouchStart={() => {
        if (state.follow) setSuspended(true);
      }}
    >
      <p className="back-row">
        <AppLink href="/" className="icon-button" aria-label="Back to poems">
          <SkipIcon dir="back" />
        </AppLink>
      </p>
      <PageHeader
        title={<span lang={poem.language}>{poem.title}</span>}
        description={
          <>
            {poem.poet} · {poem.year}
            {language ? ` · ${language.name}` : ''}
          </>
        }
      />
      <div className="reader-controls">
        <button
          type="button"
          className="play-button"
          aria-label={playingHere ? 'Pause' : 'Play'}
          aria-pressed={playingHere}
          onClick={() => player.toggle(poem, queue)}
        >
          {playingHere ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          type="button"
          className="icon-button"
          aria-pressed={saved}
          aria-label={saved ? 'Remove from library' : 'Save to library'}
          onClick={() => player.toggleFavorite(poem.id)}
        >
          <BookmarkIcon filled={saved} />
        </button>
        {resumeLine > 0 && !playingHere && (
          <button
            type="button"
            className="icon-button"
            aria-label={`Resume from line ${resumeLine + 1}`}
            onClick={() => player.play(poem, { fromLine: resumeLine, queue })}
          >
            <ResumeIcon />
          </button>
        )}
        {suspended && state.follow && state.poemId === poem.id && state.status === 'playing' && (
          <button
            type="button"
            className="icon-button"
            aria-label="Follow the audio"
            onClick={() => setSuspended(false)}
          >
            <FollowIcon />
          </button>
        )}
        <span className="reader-count">{lineCount(poem)} lines</span>
      </div>
      <p className="quiet">
        {recording
          ? `Read by ${recording.reader}. Public-domain LibriVox recording.`
          : 'No recording of this poem yet.'}
      </p>
      <PoemText
        poem={poem}
        activeLine={activeLine}
        activeWord={activeWord}
        onSeek={(line) => {
          if (state.poemId !== poem.id) player.play(poem, { fromLine: line, queue });
          else player.seekLine(line);
        }}
      />
    </div>
  );
}

import { useEffect } from 'react';
import { useSyncExternalStore } from 'react';
import { poemById } from '../catalog';
import { recordingFor } from '../audio/recordings';
import { lineCount, readPath } from '../lib/poems';
import { player } from '../lib/speech';
import { AppLink } from './Link';

let mounted = 0;

export function PlayerBar() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const poem = state.poemId ? poemById(state.poemId) : undefined;
  const credit = poem ? recordingFor(poem.id) : null;

  useEffect(() => {
    mounted += 1;
    return () => {
      mounted -= 1;
      const playing = player.getSnapshot().status === 'playing';
      queueMicrotask(() => {
        if (mounted === 0 && playing) player.pause();
      });
    };
  }, []);

  if (!poem) return null;
  const total = lineCount(poem);
  const playing = state.status === 'playing';

  return (
    <div className="player-bar" role="region" aria-label="Listening">
      <div className="player-bar-inner">
        <button
          type="button"
          className="icon-button"
          aria-label="Previous poem"
          onClick={() => player.previous()}
        >
          <SkipIcon dir="back" />
        </button>
        <button
          type="button"
          className="play-button"
          aria-label={playing ? 'Pause' : 'Play'}
          aria-pressed={playing}
          onClick={() => player.toggle(poem)}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="icon-button" aria-label="Next poem" onClick={() => player.next()}>
          <SkipIcon dir="forward" />
        </button>
        <div className="player-meta">
          <AppLink href={readPath(poem.id)} className="player-title" lang={poem.language}>
            {poem.title}
          </AppLink>
          <p className="player-sub">
            {poem.poet}
            <span aria-hidden="true"> · </span>
            <span>
              Line {Math.min(state.line + 1, total)} of {total}
            </span>
            {state.source === 'recording' && credit && (
              <>
                <span aria-hidden="true"> · </span>
                <span>Read by {credit.reader}</span>
              </>
            )}
          </p>
          {state.error && <p className="player-error">{state.error}</p>}
        </div>
      </div>
    </div>
  );
}

function SkipIcon({ dir }: { dir: 'back' | 'forward' }) {
  const points = dir === 'back' ? '15 5 7 12 15 19' : '9 5 17 12 9 19';
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={points} />
    </svg>
  );
}

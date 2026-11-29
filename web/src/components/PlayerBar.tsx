import { useEffect } from 'react';
import { useSyncExternalStore } from 'react';
import { poemById } from '../catalog';
import { lineCount, readPath } from '../lib/poems';
import { player } from '../lib/speech';
import { AppLink } from './Link';
import { PauseIcon, PlayIcon, SkipIcon } from './icons';

let mounted = 0;

export function PlayerBar() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const poem = state.poemId ? poemById(state.poemId) : undefined;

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
  const line = Math.min(state.line + 1, total);

  return (
    <div
      className="player-bar"
      role="region"
      aria-label={`Listening. ${poem.title}. Line ${line} of ${total}.`}
    >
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
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button type="button" className="icon-button" aria-label="Next poem" onClick={() => player.next()}>
          <SkipIcon dir="forward" />
        </button>
        <AppLink href={readPath(poem.id)} className="player-title" lang={poem.language}>
          {poem.title}
        </AppLink>
        {state.error && <p className="player-error">{state.error}</p>}
        <span className="player-pos">
          {line}/{total}
        </span>
      </div>
    </div>
  );
}

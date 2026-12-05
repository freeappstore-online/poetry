import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { poemById } from '../catalog';
import { lineCount, readPath } from '../lib/poems';
import { player } from '../lib/speech';
import { AppLink } from './Link';
import { PauseIcon, PlayIcon, SkipIcon } from './icons';

let mounted = 0;

export function PlayerBar() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const poem = state.poemId ? poemById(state.poemId) : undefined;
  const barRef = useRef<HTMLDivElement>(null);
  const [scrub, setScrub] = useState<number | null>(null);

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

  useEffect(() => {
    const root = document.documentElement;
    const el = barRef.current;
    if (!el) {
      root.style.removeProperty('--player-h');
      return;
    }
    const apply = () => root.style.setProperty('--player-h', `${el.offsetHeight}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--player-h');
    };
  }, [poem?.id, state.error]);

  if (!poem) return null;
  const total = lineCount(poem);
  const playing = state.status === 'playing';
  const line = Math.min(state.line + 1, total);
  const at = scrub ?? state.line;

  function commitScrub(event: { currentTarget: HTMLInputElement }) {
    player.seekLine(Number(event.currentTarget.value));
    setScrub(null);
  }

  return (
    <div
      ref={barRef}
      className="player-bar"
      role="region"
      aria-label={state.synchronized ? `Listening. ${poem.title}. Line ${line} of ${total}.` : `Listening. ${poem.title}. Community reading.`}
    >
      {state.error ? <p className="player-error">{state.error}</p> : null}
      {total > 1 && state.synchronized ? (
        <div className="player-seek">
          <span aria-hidden="true">{Math.min(at + 1, total)}</span>
          <input
            type="range"
            min={0}
            max={total - 1}
            step={1}
            value={Math.min(at, total - 1)}
            onChange={(event) => setScrub(Number(event.target.value))}
            onPointerUp={commitScrub}
            onKeyUp={commitScrub}
            onBlur={commitScrub}
            aria-label="Line"
            aria-valuetext={`Line ${Math.min(at + 1, total)} of ${total}`}
          />
          <span aria-hidden="true">{total}</span>
        </div>
      ) : null}
      <div className="player-main">
        <AppLink href={readPath(poem.id)} className="player-title" lang={poem.language}>
          {poem.title}
        </AppLink>
        <div className="player-controls">
          <button type="button" className="tap" aria-label="Previous poem" onClick={() => player.previous()}>
            <SkipIcon dir="back" />
          </button>
          <button
            type="button"
            className="tap-play"
            aria-label={playing ? 'Pause' : 'Play'}
            aria-pressed={playing}
            onClick={() => player.toggle(poem)}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button type="button" className="tap" aria-label="Next poem" onClick={() => player.next()}>
            <SkipIcon dir="forward" />
          </button>
        </div>
      </div>
    </div>
  );
}

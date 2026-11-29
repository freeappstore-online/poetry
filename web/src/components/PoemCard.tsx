import type { Poem } from '../catalog/types';
import { recordingFor } from '../audio/recordings';
import { firstLine, languageLabel, readPath } from '../lib/poems';
import { player } from '../lib/speech';
import { AppLink } from './Link';
import { AudioIcon, BookmarkIcon, PauseIcon, PlayIcon } from './icons';

export function PoemCard({
  poem,
  queue,
  favorite,
  playing,
}: {
  poem: Poem;
  queue?: Poem[];
  favorite: boolean;
  playing: boolean;
}) {
  const audio = recordingFor(poem.id) !== null;
  return (
    <li className="poem-row">
      <AppLink href={readPath(poem.id)} className="poem-row-main">
        <span className="poem-row-title" lang={poem.language}>{poem.title}</span>
        <span className="poem-row-meta">
          {poem.poet} · {poem.year} · {languageLabel(poem.language)}
          {' · '}
          <span className={audio ? 'audio-yes' : 'audio-no'}>
            {audio ? <AudioIcon /> : null}
            {audio ? 'Audio' : 'Text only'}
          </span>
        </span>
        <span className="poem-row-line">{firstLine(poem)}</span>
      </AppLink>
      <div className="poem-row-actions">
        {audio ? (
          <button
            type="button"
            className="tap-play"
            aria-label={playing ? `Pause ${poem.title}` : `Play ${poem.title}`}
            aria-pressed={playing}
            onClick={() => player.toggle(poem, queue)}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
        ) : null}
        <button
          type="button"
          className="tap"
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

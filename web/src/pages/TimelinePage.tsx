import { useEffect, useMemo, useState } from 'react';
import { useSyncExternalStore } from 'react';
import { useDocumentTitle } from '@freeappstore/sdk/ui';
import { POEMS } from '../catalog';
import { LANGUAGES } from '../catalog/languages';
import {
  COUNTRIES,
  ERAS,
  FORMS,
  audiblePoems,
  buildTimeline,
  formLabel,
  poetById,
  type TimelineEra,
} from '../catalog/poets';
import type { Poem } from '../catalog/types';
import { PoemCard } from '../components/PoemCard';
import { TopBar } from '../components/TopBar';
import { PauseIcon, PlayIcon, ReadIcon } from '../components/icons';
import { player, type PlayerSnapshot } from '../lib/speech';

const AXIS_START = 1550;
const AXIS_END = 1930;
const AXIS_SPAN = AXIS_END - AXIS_START;
const YEAR_MARKS = [1550, 1650, 1750, 1850, 1930];

type Slice = { kind: 'era'; id: string } | { kind: 'poet'; id: string };

interface TimelineView {
  language: string;
  country: string;
  form: string;
  selection: Slice | null;
}

function axisPct(year: number): number {
  return ((year - AXIS_START) / AXIS_SPAN) * 100;
}

function sameSlice(a: Slice | null, b: Slice): boolean {
  return a?.kind === b.kind && a?.id === b.id;
}

/** `poet` is the open slice when both are set. `era` is then that poet's movement. */
function readView(): TimelineView {
  const params = new URLSearchParams(window.location.search);
  const poetId = params.get('poet') ?? '';
  const eraId = params.get('era') ?? '';
  let selection: Slice | null = null;
  if (poetId && poetById(poetId)) selection = { kind: 'poet', id: poetId };
  else if (eraId && ERAS.some((era) => era.id === eraId)) selection = { kind: 'era', id: eraId };
  return {
    language: params.get('lang') ?? '',
    country: params.get('country') ?? '',
    form: params.get('form') ?? '',
    selection,
  };
}

function writeView(view: TimelineView) {
  const params = new URLSearchParams();
  if (view.language) params.set('lang', view.language);
  if (view.country) params.set('country', view.country);
  if (view.form) params.set('form', view.form);
  if (view.selection?.kind === 'era') params.set('era', view.selection.id);
  if (view.selection?.kind === 'poet') {
    const poet = poetById(view.selection.id);
    if (poet) params.set('era', poet.movement);
    params.set('poet', view.selection.id);
  }
  const query = params.toString();
  const next = query ? `/timeline?${query}` : '/timeline';
  const current = `${window.location.pathname}${window.location.search}`;
  if (current !== next) window.history.replaceState(null, '', next);
}

function eraPoems(era: TimelineEra): Poem[] {
  return era.poets.flatMap((item) => item.poems);
}

function queueMode(queue: Poem[], snapshot: PlayerSnapshot): 'playing' | 'paused' | 'idle' {
  if (!snapshot.poemId || !queue.some((poem) => poem.id === snapshot.poemId)) return 'idle';
  if (snapshot.status === 'playing') return 'playing';
  if (snapshot.status === 'paused') return 'paused';
  return 'idle';
}

export function TimelinePage() {
  const snapshot = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const [view, setView] = useState(readView);
  useDocumentTitle('Timeline — Poetry');

  useEffect(() => {
    writeView(view);
  }, [view]);

  const timeline = useMemo(
    () => buildTimeline(POEMS, {
      language: view.language || undefined,
      country: view.country || undefined,
      form: view.form || undefined,
    }),
    [view.language, view.country, view.form],
  );

  const readSlice = (slice: Slice) => {
    setView((current) => ({
      ...current,
      selection: sameSlice(current.selection, slice) ? null : slice,
    }));
  };

  const playSlice = (slice: Slice, poems: Poem[]) => {
    const queue = audiblePoems(poems);
    setView((current) => ({ ...current, selection: slice }));
    const mode = queueMode(queue, player.getSnapshot());
    if (mode === 'playing') player.pause();
    else if (mode === 'paused') player.resume();
    else if (queue[0]) player.play(queue[0], { queue });
  };

  return (
    <>
      <TopBar />
      <main className="screen" id="content">
        <section className="hero">
          <h1 className="hero-title">Poets across time.</h1>
          <p className="hero-sub">
            Filter by language, country, or the kind of poem. Play what has a recording, or read the slice.
          </p>
          <div className="chip-row" role="group" aria-label="Language">
            <Chip pressed={view.language === ''} onClick={() => setView((current) => ({ ...current, language: '' }))}>
              All
            </Chip>
            {LANGUAGES.map((item) => (
              <Chip
                key={item.code}
                pressed={view.language === item.code}
                onClick={() => setView((current) => ({ ...current, language: item.code }))}
              >
                {item.nativeName}
              </Chip>
            ))}
          </div>
          <div className="chip-row" role="group" aria-label="Country">
            <Chip pressed={view.country === ''} onClick={() => setView((current) => ({ ...current, country: '' }))}>
              All
            </Chip>
            {COUNTRIES.map((country) => (
              <Chip
                key={country}
                pressed={view.country === country}
                onClick={() => setView((current) => ({ ...current, country }))}
              >
                {country}
              </Chip>
            ))}
          </div>
          <div className="chip-row" role="group" aria-label="Kind of poem">
            <Chip pressed={view.form === ''} onClick={() => setView((current) => ({ ...current, form: '' }))}>
              All
            </Chip>
            {FORMS.map((form) => (
              <Chip
                key={form}
                pressed={view.form === form}
                onClick={() => setView((current) => ({ ...current, form }))}
              >
                {formLabel(form)}
              </Chip>
            ))}
          </div>
        </section>

        <div className="era-axis" role="region" aria-label="Eras">
          <div className="era-axis-track">
            <div className="era-scale">
              {YEAR_MARKS.map((year) => (
                <span key={year} className="era-year" style={yearStyle(year)}>{year}</span>
              ))}
            </div>
            <div className="era-line" />
            {timeline.map(({ era }) => {
              const slice: Slice = { kind: 'era', id: era.id };
              return (
                <button
                  key={era.id}
                  type="button"
                  className={`era-bar ${era.id}`}
                  style={{
                    marginLeft: `${axisPct(era.start)}%`,
                    width: `${axisPct(era.end) - axisPct(era.start)}%`,
                  }}
                  aria-label={`Read ${era.label}`}
                  aria-pressed={sameSlice(view.selection, slice)}
                  onClick={() => readSlice(slice)}
                >
                  <span className="era-bar-label">{era.label}</span>
                  <span className="era-bar-years">{era.start}–{era.end}</span>
                </button>
              );
            })}
          </div>
        </div>

        {timeline.length === 0 ? (
          <p className="quiet">Nothing matches. Try another language, country, or kind of poem.</p>
        ) : (
          <div className="timeline-eras">
            {timeline.map((item) => {
              const poems = eraPoems(item);
              const eraSlice: Slice = { kind: 'era', id: item.era.id };
              return (
                <section key={item.era.id} className="timeline-era">
                  <div className="timeline-row">
                    <div className="timeline-row-main">
                      <h2 className="kicker">{item.era.label}</h2>
                      <p className="timeline-meta">{item.era.start}–{item.era.end}</p>
                    </div>
                    <SliceActions
                      name={item.era.label}
                      poems={poems}
                      selected={sameSlice(view.selection, eraSlice)}
                      snapshot={snapshot}
                      onRead={() => readSlice(eraSlice)}
                      onPlay={() => playSlice(eraSlice, poems)}
                    />
                  </div>
                  {sameSlice(view.selection, eraSlice) ? <SlicePoems poems={poems} snapshot={snapshot} /> : null}
                  <ul className="timeline-poets">
                    {item.poets.map(({ poet, poems: poetPoems }) => {
                      const poetSlice: Slice = { kind: 'poet', id: poet.id };
                      return (
                        <li key={poet.id}>
                          <div className="timeline-row">
                            <div className="timeline-row-main">
                              <span className="timeline-name" lang={poet.language}>{poet.name}</span>
                              {poet.nameLatin ? <span className="timeline-latin" lang="en">{poet.nameLatin}</span> : null}
                              <span className="timeline-meta" lang="en">{poet.birth}–{poet.death} · {poet.country}</span>
                            </div>
                            <SliceActions
                              name={poet.name}
                              lang={poet.language}
                              poems={poetPoems}
                              selected={sameSlice(view.selection, poetSlice)}
                              snapshot={snapshot}
                              onRead={() => readSlice(poetSlice)}
                              onPlay={() => playSlice(poetSlice, poetPoems)}
                            />
                          </div>
                          {sameSlice(view.selection, poetSlice) ? (
                            <SlicePoems poems={poetPoems} snapshot={snapshot} />
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}

function yearStyle(year: number): { left?: string; right?: string; transform?: string } {
  if (year === AXIS_START) return { left: '0' };
  if (year === AXIS_END) return { right: '0' };
  return { left: `${axisPct(year)}%`, transform: 'translateX(-50%)' };
}

function SliceActions({
  name,
  lang,
  poems,
  selected,
  snapshot,
  onRead,
  onPlay,
}: {
  name: string;
  lang?: string;
  poems: Poem[];
  selected: boolean;
  snapshot: PlayerSnapshot;
  onRead: () => void;
  onPlay: () => void;
}) {
  const queue = audiblePoems(poems);
  const playing = queueMode(queue, snapshot) === 'playing';
  return (
    <div className="timeline-actions">
      {queue.length > 0 ? (
        <button
          type="button"
          className="tap-play"
          lang={lang}
          aria-label={playing ? `Pause ${name}` : `Play ${name}`}
          aria-pressed={playing}
          onClick={onPlay}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
      ) : null}
      <button
        type="button"
        className="tap"
        lang={lang}
        aria-label={`Read ${name}`}
        aria-pressed={selected}
        onClick={onRead}
      >
        <ReadIcon />
      </button>
    </div>
  );
}

function SlicePoems({ poems, snapshot }: { poems: Poem[]; snapshot: PlayerSnapshot }) {
  const queue = audiblePoems(poems);
  return (
    <ul className="poem-list timeline-poems">
      {poems.map((poem) => (
        <PoemCard
          key={poem.id}
          poem={poem}
          queue={queue}
          favorite={snapshot.favorites.includes(poem.id)}
          playing={snapshot.poemId === poem.id && snapshot.status === 'playing'}
        />
      ))}
    </ul>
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

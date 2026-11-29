/**
 * Community narration from this browser (poetry#2). A signed-in listener who opts in
 * lets this device narrate English poems that have no published recording yet. Kokoro
 * runs in a worker and is loaded only after this module is imported from the Listening page.
 */
import { useSyncExternalStore } from 'react';
import type { GenerationSubmissionStatus } from '@freeappstore/sdk';
import {
  contributeKokoro,
  deleteKokoroModel,
  kokoroDevice,
  kokoroEncoder,
  type KokoroRunner,
} from '@freeappstore/sdk/generation-kokoro';
import { fas } from '../fas';
import {
  COMMUNITY_ENGINE,
  COMMUNITY_LANGUAGE,
  COMMUNITY_SET,
} from '../lib/communityAudio';

export { COMMUNITY_SET };
export const ANDROID_CONTRIBUTE_URL = 'freeappstore://native/contribute/poetry';
export const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

const OPT_IN_KEY = 'poetry-contribute';

export function getContributeOptIn(): boolean {
  try {
    return localStorage.getItem(OPT_IN_KEY) === '1';
  } catch {
    return false;
  }
}

/** Why this browser cannot narrate, or the encoder settings to narrate with. */
export async function webSupport(): Promise<AudioEncoderConfig | 'language' | 'browser'> {
  if (COMMUNITY_ENGINE !== 'kokoro' || !/^en\b/i.test(COMMUNITY_LANGUAGE)) return 'language';
  return (await kokoroEncoder()) ?? 'browser';
}

export type ContributeStage =
  | { stage: 'idle' }
  | { stage: 'loading'; progress: number }
  | { stage: 'claiming' }
  | { stage: 'narrating'; key: string; progress: number }
  | { stage: 'no-work' }
  | { stage: 'error'; message: string };

export interface ContributeState {
  running: boolean;
  status: ContributeStage;
  sent: number;
  submissions: Partial<Record<GenerationSubmissionStatus, number>> | null;
}

let state: ContributeState = { running: false, status: { stage: 'idle' }, sent: 0, submissions: null };
const listeners = new Set<() => void>();

function set(next: Partial<ContributeState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export function useContribute(): ContributeState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

export function setContributeOptIn(on: boolean) {
  try {
    localStorage.setItem(OPT_IN_KEY, on ? '1' : '0');
  } catch {
    /* Private mode can refuse the write. The toggle still applies for this visit. */
  }
  if (on) return;
  stopContributing();
  runner?.dispose();
  runner = null;
  deleteKokoroModel().catch(() => {});
}

export async function loadSubmissions() {
  if (!fas.auth.user) return;
  const counts: ContributeState['submissions'] = {};
  for (const submission of await fas.generation.mySubmissions()) {
    counts[submission.status] = (counts[submission.status] ?? 0) + 1;
  }
  set({ submissions: counts });
}

let runner: KokoroRunner | null = null;
let controller: AbortController | null = null;
let wakeLock: WakeLockSentinel | null = null;

/** Narrate until the queue is empty, Stop, or an error. Keep this tab open meanwhile. */
export async function startContributing(config: AudioEncoderConfig) {
  if (state.running || !COMMUNITY_SET) return;
  const { KokoroRunner: Runner } = await import('@freeappstore/sdk/generation-kokoro');
  controller = new AbortController();
  const { signal } = controller;
  set({ running: true, status: { stage: 'claiming' } });
  wakeLock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
  try {
    runner ??= new Runner({
      createWorker: () => new Worker(new URL('./narrator.worker.ts', import.meta.url), { type: 'module' }),
      encoder: config,
      device: await kokoroDevice(),
    });
    const { stopped } = await contributeKokoro(fas.generation, {
      runner,
      setId: COMMUNITY_SET,
      signal,
      onEvent: (event) => {
        if (event.type === 'loading') set({ status: { stage: 'loading', progress: event.progress } });
        else if (event.type === 'claimed') set({ status: { stage: 'narrating', key: event.job.key, progress: 0 } });
        else if (event.type === 'progress') {
          set({
            status: {
              stage: 'narrating',
              key: event.job.key,
              progress: event.progress.sentences
                ? event.progress.sentence / event.progress.sentences
                : 0,
            },
          });
        } else if (event.type === 'submitted') {
          set({ sent: state.sent + 1, status: { stage: 'claiming' } });
          loadSubmissions().catch(() => {});
        } else if (event.type !== 'generated') {
          set({ status: { stage: 'claiming' } });
        }
      },
    });
    if (stopped === 'no-work') set({ status: { stage: 'no-work' } });
  } catch (error) {
    if (!signal.aborted) {
      set({ status: { stage: 'error', message: error instanceof Error ? error.message : String(error) } });
    }
  } finally {
    if (signal.aborted) set({ status: { stage: 'idle' } });
    set({ running: false });
    wakeLock?.release().catch(() => {});
    wakeLock = null;
    controller = null;
  }
}

export function stopContributing() {
  controller?.abort();
}

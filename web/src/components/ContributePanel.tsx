import { useEffect, useState } from 'react';
import type { User } from '@freeappstore/sdk';
import { poemById } from '../catalog';
import { fas } from '../fas';
import {
  ANDROID_CONTRIBUTE_URL,
  getContributeOptIn,
  isAndroid,
  loadSubmissions,
  setContributeOptIn,
  startContributing,
  stopContributing,
  useContribute,
  webSupport,
  type ContributeStage,
} from '../contrib/contribute';

/** Opt-in English narration. This module is loaded only from the Listening page. */
export function ContributePanel() {
  const [support, setSupport] = useState<Awaited<ReturnType<typeof webSupport>> | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [optIn, setOptIn] = useState(getContributeOptIn);
  const { running, status, sent, submissions } = useContribute();

  useEffect(() => {
    webSupport().then(setSupport).catch(() => setSupport('browser'));
  }, []);

  useEffect(() => fas.auth.onChange((next) => {
    setUser(next);
    if (next) loadSubmissions().catch(() => {});
  }), []);

  const toggle = (on: boolean) => {
    setContributeOptIn(on);
    setOptIn(on);
  };

  return (
    <div className="contribute-panel">
      {support === 'language' && (
        <p className="quiet">This browser can contribute English recordings only.</p>
      )}
      {support === 'browser' && (
        <p className="quiet">
          This browser cannot encode the recording. Firefox is one of those. The FreeAppStore
          app on a phone can contribute instead.
        </p>
      )}
      {support && typeof support === 'object' && !user && (
        <div className="button-row">
          <p>Sign in to contribute. The voice downloads to this device only after you start.</p>
          <button type="button" className="text-button" onClick={() => fas.auth.signIn('github')}>
            GitHub
          </button>
          <button type="button" className="text-button" onClick={() => fas.auth.signIn('google')}>
            Google
          </button>
        </div>
      )}
      {support && typeof support === 'object' && user && (
        <div className="contribute-signed-in">
          <label className="check-row">
            <input type="checkbox" checked={optIn} onChange={(event) => toggle(event.target.checked)} />
            Let this device narrate English poems
          </label>
          {optIn && (
            <>
              <p className="quiet">
                Starting downloads the English voice (about 90 MB, or about 330 MB on a faster
                GPU) and keeps this tab awake. Turning this off deletes that download.
              </p>
              <div className="button-row">
                {running ? (
                  <button type="button" className="text-button" onClick={stopContributing}>
                    Stop
                  </button>
                ) : (
                  <button type="button" className="play-button" onClick={() => void startContributing(support)}>
                    Start
                  </button>
                )}
                <span role="status" className="quiet">{statusText(status)}</span>
              </div>
              {sent > 0 && (
                <p className="quiet">
                  Sent {sent} from this tab. A recording is published after the platform accepts it.
                </p>
              )}
              {submissions && Object.keys(submissions).length > 0 && (
                <p className="quiet">
                  Yours: {submissions.accepted ?? 0} accepted, {submissions.pending ?? 0} waiting,{' '}
                  {(submissions.rejected ?? 0) + (submissions.superseded ?? 0)} not used.
                </p>
              )}
            </>
          )}
          <p className="quiet">
            Signed in as {user.login}.{' '}
            <button
              type="button"
              className="text-button"
              onClick={() => {
                stopContributing();
                void fas.auth.signOut();
              }}
            >
              Sign out
            </button>
          </p>
        </div>
      )}
      {isAndroid && (
        <p>
          The FreeAppStore Android app can narrate in the background.{' '}
          <a href={ANDROID_CONTRIBUTE_URL}>Open Contribute</a>
        </p>
      )}
    </div>
  );
}

function statusText(status: ContributeStage): string {
  switch (status.stage) {
    case 'loading':
      return `Downloading the voice, ${Math.round(status.progress * 100)}%`;
    case 'claiming':
      return 'Looking for a poem…';
    case 'narrating': {
      const title = poemById(status.key)?.title ?? status.key;
      return `Narrating ${title}, ${Math.round(status.progress * 100)}%`;
    }
    case 'no-work':
      return 'Every English poem already has a recording.';
    case 'error':
      return status.message;
    default:
      return '';
  }
}

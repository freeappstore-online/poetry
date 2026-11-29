import { useSyncExternalStore } from 'react';
import { useDocumentTitle } from '@freeappstore/sdk/ui';
import { player } from '../lib/speech';
import { TopBar } from '../components/TopBar';

export function SettingsPage() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  useDocumentTitle('Listening — Poetry');

  return (
    <>
      <TopBar title="Listening" />
      <main className="screen" id="content">
        <p className="hero-sub">
          Each English poem plays one public-domain LibriVox reading. Russian poems have no free recording yet.
          This app does not speak with a browser voice.
        </p>
        <form className="settings-form" onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="speech-rate">
            Speed
            <span className="rate-value">{state.rate.toFixed(2)}×</span>
          </label>
          <input
            id="speech-rate"
            type="range"
            min={0.5}
            max={2}
            step={0.05}
            value={state.rate}
            onChange={(event) => player.setRate(Number(event.target.value))}
          />
          <label className="check-row">
            <input
              type="checkbox"
              checked={state.follow}
              onChange={(event) => player.setFollow(event.target.checked)}
            />
            Scroll with the audio
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={state.continueNext}
              onChange={(event) => player.setContinueNext(event.target.checked)}
            />
            Continue to the next poem
          </label>
        </form>
        <section className="about-block">
          <h2>About the shelf</h2>
          <p>
            Poems are in the public domain. Listening highlights each line, and a tap on a line starts there.
            Text size and theme are on your profile. Favorites and your place in a poem stay on this device.
          </p>
        </section>
      </main>
    </>
  );
}

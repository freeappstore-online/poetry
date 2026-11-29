import { useSyncExternalStore } from 'react';
import { PageHeader } from '@freeappstore/sdk/ui';
import { player } from '../lib/speech';

export function SettingsPage() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);

  return (
    <div className="screen">
      <PageHeader
        title="Listening"
        description="Each English poem plays one public-domain LibriVox reading. The reader’s name is on the poem. Famous actors’ albums are still under copyright, so they are not on this shelf. Russian poems have no free recording yet. This app does not speak with a browser voice."
      />
      <form
        className="settings-form"
        onSubmit={(event) => event.preventDefault()}
      >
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
          Poems are in the public domain. Listening highlights each line, and a tap on a line starts
          there. Text size and theme live on your profile. Favorites and your place in a poem stay on
          this device.
        </p>
        <p>
          Another language is a catalog file of the same shape, registered next to English and Russian.
          See the README in the app repository.
        </p>
      </section>
    </div>
  );
}

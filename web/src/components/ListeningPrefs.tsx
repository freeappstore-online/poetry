import { useSyncExternalStore } from 'react';
import { player } from '../lib/speech';

export function ListeningPrefs() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  return (
    <section className="listening-prefs" aria-labelledby="listening-prefs-heading">
      <h2 id="listening-prefs-heading">Listening</h2>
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
      <p className="quiet">Poems play a recording. This app does not speak with a browser voice.</p>
    </section>
  );
}

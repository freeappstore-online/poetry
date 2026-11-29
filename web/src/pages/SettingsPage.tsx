import { useEffect, useState } from 'react';
import { useSyncExternalStore } from 'react';
import { PageHeader } from '@freeappstore/sdk/ui';
import { LANGUAGES } from '../catalog/languages';
import { POEMS } from '../catalog';
import { player } from '../lib/speech';

interface DeviceVoice {
  voiceURI: string;
  name: string;
  lang: string;
}

export function SettingsPage() {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  const [voices, setVoices] = useState<DeviceVoice[]>([]);

  useEffect(() => {
    const load = () => {
      if (typeof speechSynthesis === 'undefined') return;
      setVoices(
        speechSynthesis.getVoices().map((voice) => ({
          voiceURI: voice.voiceURI,
          name: voice.name,
          lang: voice.lang,
        })),
      );
    };
    load();
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);

  return (
    <div className="screen">
      <PageHeader
        title="Listening"
        description="Playback uses a voice already on this device. Nothing is sent to a server."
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
        {LANGUAGES.map((language) => {
          const matching = voices.filter((voice) => voice.lang.toLowerCase().startsWith(language.code));
          const count = POEMS.filter((poem) => poem.language === language.code).length;
          return (
            <label key={language.code} htmlFor={`voice-${language.code}`}>
              {language.nativeName} voice
              <span className="quiet"> {count} poems</span>
              <select
                id={`voice-${language.code}`}
                value={state.voices[language.code] ?? ''}
                onChange={(event) => player.setVoice(language.code, event.target.value)}
              >
                <option value="">Device default</option>
                {matching.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
              {voices.length > 0 && matching.length === 0 && (
                <span className="quiet">No {language.name} voice is installed on this device yet.</span>
              )}
            </label>
          );
        })}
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

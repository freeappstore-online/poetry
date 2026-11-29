# Poetry

Read and listen to poems. English and Russian are on the shelf; any language can be added the same way.

**Category:** Learning  
**Live:** [poetry.freeappstore.online](https://poetry.freeappstore.online)

Listening highlights the line being read. Tap a line to start there. Speed, follow-along, and “continue to the next poem” are remembered on the device, with favorites and your place in a poem.

Poems with a recording play a file stored with the app (`web/public/audio/<poem-id>.mp3`). The reader’s name is in `web/src/audio/recordings.ts`. LibriVox files are volunteer readings, public domain in the United States. Famous actors’ albums of these poems are still under copyright, so they are not on this shelf. The app never uses the browser speech voice.

Russian poems play when a LibriVox reading of that poem is vendored. Two short lyrics, «Умом Россию не понять» and «Шепот, робкое дыханье», play a generated Piper sample (voice Irina) so the voice can be judged. The same voice reading «Я вас любил» and «Парус» is at `/audio/samples/`, beside the LibriVox file for the first of those. Other Russian poems stay quiet.

A Kokoro English job set remains registered (`communitySet` in `web/src/audio/config.json`). The app does not play those files and does not ask a listener to generate them. Some LibriVox editions differ slightly from the printed text: Blake’s title is spoken as “Tiger”, and some Dickinson texts are edited. The highlight follows the recording’s length, split evenly across lines.

## Development

```bash
pnpm install
pnpm dev
```

From `web/`: `pnpm test` and `pnpm exec tsc -b`.

## Add a language

1. Add the language to `web/src/catalog/languages.ts` (`code`, English name, native name, speech locale, `ltr` or `rtl`).
2. Add `web/src/catalog/<code>.json`: an array of poems with `id`, `title`, `poet`, optional `poetLatin`, `year`, `language`, `tags`, and `stanzas` (arrays of lines).
3. Import that file in `web/src/catalog/index.ts` and spread it into `POEMS`.

Use public-domain texts only. Ids stay stable once published (`ru-parus`, `en-ozymandias`).

## License

MIT

# Poetry

Read and listen to poems. English and Russian are on the shelf; any language can be added the same way.

**Category:** Learning  
**Live:** [poetry.freeappstore.online](https://poetry.freeappstore.online)

Listening highlights the line being read. Tap a line to start there. Speed, follow-along, and “continue to the next poem” are remembered on the device, with favorites and your place in a poem.

English poems play a generated reading: the Kokoro v1.0 narrations (voice `af_heart`) accepted in the app's community job set (`communitySet` in `web/src/audio/config.json`), vendored as `web/public/audio/<poem-id>.m4a` with their sentence timings in `web/src/audio/segments.json`. The highlight moves through each sentence line by line. The app never uses the browser speech voice.

Russian poems have no recording yet and stay quiet. Poetry audio is meant to be people's own readings, contributed and vetted by the app owner; there is no LibriVox audio (its readings open and close with spoken disclaimers) and no AI voice for Russian.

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

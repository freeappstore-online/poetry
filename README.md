# Poetry

Read and listen to poems. English and Russian are on the shelf; any language can be added the same way.

**Category:** Learning  
**Live:** [poetry.freeappstore.online](https://poetry.freeappstore.online)

Listening uses a voice already on the device (`speechSynthesis`). The line being read is highlighted. Tap a line to start there. Speed, follow-along, and “continue to the next poem” are remembered on the device, with favorites and your place in a poem. Nothing is uploaded.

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

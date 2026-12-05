# Poetry

Read and listen to poems. English and Russian are on the shelf; any language can be added the same way.

**Category:** Learning  
**Live:** [poetry.freeappstore.online](https://poetry.freeappstore.online)

Listening highlights the line being read. Tap a line to start there. Speed, follow-along, and “continue to the next poem” are remembered on the device, with favorites and your place in a poem.

English poems play a generated reading: the Kokoro v1.0 narrations (voice `af_heart`) accepted in the app's community job set (`communitySet` in `web/src/audio/config.json`), vendored as `web/public/audio/<poem-id>.m4a` with their sentence timings in `web/src/audio/segments.json`. The production build matches their loudness while preserving the vendored originals and sentence timing. The highlight moves through each sentence line by line. The app never uses the browser speech voice.

People can contribute their own readings from each poem: record with the microphone or choose WAV, M4A/MP4 or Ogg Opus audio, preview it, enter a reader credit and confirm CC BY 4.0 publication permission. Draft audio stays in IndexedDB on this device until submitted. Sign in to submit and check status. Pending readings are private to the contributor and owner, expire after 30 days, and are limited to 25 MB/30 minutes, three pending and five submissions per day.

The local waveform editor supports drag or numeric selection, trim, delete selection, undo/redo, reset to the original, and selection playback. The original and cut list survive a reload. Each edit is prepared toward **−18 LUFS integrated loudness**, with bounded peak protection and before/after previews. Silent, clipped or unusually quiet recordings receive explicit feedback; the app does not claim a constrained result reached the target. The matched preview is the exact WAV submitted for review. From **Your submissions for this poem**, **Edit a copy** loads an existing recording into a new local draft without changing its current review/publication status.

Generated English files use the same target during the GitHub Actions asset build. Decoded published files must be within 0.5 LU of −18 LUFS with true peak no higher than −1 dBTP; `audio/loudness.json` records source/output hashes and measured levels. See [reading loudness](docs/reading-loudness.md) for the meter, limiter, limits and reference checks. The editor prepares ordinary UI submissions; the platform API does not independently certify loudness from custom clients.

The owner reviews complete recordings in **Profile → Review community readings** and approves or rejects them with a private note. One approved human reading per poem becomes public and takes priority over the bundled English narration. Contributors and the owner can withdraw readings. Human recordings currently have no line timings, so line highlighting and line seeking are disabled; pause/resume retains the current playback time. English falls back to its bundled narration if a human reading cannot load. Russian stays quiet until a human reading is approved. There is no LibriVox audio and no AI voice for Russian.

The `Register human readings catalog` workflow registers the English and Russian public works and their exact text hashes using the app repository's main OIDC identity. Changed editions cannot use old submissions. The bounded platform publication service and its lifecycle/privacy rules are defined in platform ADR-006. Account deletion removes the contributor's recordings; app removal removes all of its readings. Public copies already downloaded may remain after withdrawal.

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

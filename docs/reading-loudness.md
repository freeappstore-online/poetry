# Reading loudness

Poetry prepares each edited human reading toward **−18 LUFS integrated**. This
is a product target for spoken audio, consistent with the AES's internet-audio
guidance; it is not the EBU's −23 LUFS broadcast distribution target.

The editor decodes to mono 16 kHz PCM, retains the original locally, and renders
the chosen cuts before measuring and preparing audio in a dedicated worker.
Changing a cut cancels obsolete preparation. The prepared WAV is both the
listening preview and the exact file submitted for owner review. The owner still
judges pronunciation, noise, pacing, clipping and the performance itself.

The meter implements the BS.1770 K-weighted integrated measurement: 400 ms
blocks spaced 100 ms apart, an absolute −70 LUFS gate and a relative −10 LU gate.
That means pauses do not make an otherwise strong voice receive an excessive
boost, and two clips with the same highest sample are not mistaken for being
equally loud. The implementation has independent FFmpeg comparisons at 16,
24, 44.1 and 48 kHz, including real speech and level/silence differences.

Preparation applies gain, with a **+12 dB maximum boost**. A **5 ms lookahead
peak limiter**, with a fast attack and an 80 ms recovery, protects brief loud
transients while leaving the body of the reading alone. Its maximum allowed
reduction is 6 dB. The output is measured again and, within these limits,
corrected toward the target. This is peak protection, not automatic leveling
that follows every word or phrase.

The peak meter uses the BS.1770 four-phase interpolation FIR and a longer
eight-phase reflected-edge check. The latter protects cuts that start or finish
on a steep waveform, where downstream resamplers can reconstruct larger peaks.
The output ceiling is **−2 dB on this oversampled estimate**, reserving headroom
relative to the usual −1 dBTP distribution ceiling. This is not a certified
broadcast true-peak meter; independent tests verify exported PCM with FFmpeg,
including inter-sample peak and near-Nyquist boundary cases.

Silence and clips shorter than one second are not prepared for submission.
Already clipped input is flagged: reducing its gain cannot undo distortion.
Clips needing excessive gain or peak reduction receive a safe level and an
explicit `limited` result showing their measured output. The app does not claim
that such a result reached −18 LUFS. A closer microphone position, a quieter room
or a new take is often the right correction.

The generated English shelf files are normalized during the GitHub Actions
asset build, using FFmpeg loudnorm and an independent decoded-output check. The
vendored source assets are retained; the published `audio/loudness.json` records
the input and output hashes and measurements. This release preparation never
requires a contributor to run FFmpeg or send an unedited private draft to a
server.

References:

- [ITU-R BS.1770-5: loudness and true-peak measurement](https://www.itu.int/rec/R-REC-BS.1770-5-202311-I)
- [AES: loudness normalization, including spoken audio at −18 LUFS](https://aes.org/resources/audio-topics/loudness-project/loudness-normalization/)
- [AES TD1008, September 2021](https://aes.org/wp-content/uploads/2026/10/20210924_TD1008_v3.13.pdf)
- [EBU R 128: programme loudness and permitted maximum peak level](https://tech.ebu.ch/publications/r128/)

Run the reference checks with `pnpm --filter @poetry/web test`. FFmpeg must be
available on CI; reference cases are skipped on a local machine without it.
All release builds and asset processing run on GitHub Actions.

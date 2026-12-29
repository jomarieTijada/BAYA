# Pronunciation maintenance

The current [recording inventory](cropped.csv) pairs the original and cropped paths with the previous audio ID, duration in milliseconds, SHA-256, waveform match and runtime path. A blank ID means the recording has no approved runtime mapping. Each sound in a paired D/R recording shares a single clip. The app never substitutes the paired vowels for an isolated vowel or a base syllable for a closed one.

## Updating a clip

1. Keep both `sounds/` and `Voice_cropped/` at repository root. Confirm the recording by listening and checking its teaching context. Review the inventory row, preserve its ID and update the source checksum, decoded duration and provenance. A new approval also needs matching curriculum and test changes. Keep the D/R review list in [content/audio](../../apps/mobile/content/audio/index.ts) consistent with the decision.
2. Run `python scripts/audio/sync_cropped.py --write` from repository root. This copies only the approved recordings without changing the audio and regenerates static Metro imports. It never deletes old clips. Resolve unexpected files by reviewing them separately.
3. Run `python scripts/audio/sync_cropped.py` to verify sources, runtime files and registry. Then run `npm run export:web` and `python scripts/audio/sync_cropped.py --export apps/mobile/dist`. The latter checks names and revisions in the generated offline manifest against the inventory.
4. Run `node scripts/audio/verify_offline.mjs` with Chrome available. The test uses a new localhost port, simulates standalone display, mutes media elements, disables the network for the test page and stops its server. Set `BAYA_ANDROID_SERIAL` only for an authorized phone with Chrome. This opens a test tab, downloads the offline package and closes the tab afterward. Use the default random port to isolate the test from learner data.

The [cleanup report](../cleanup/20261227/README.md) describes pending recordings. The other inventories, listening worksheet and browser results here document the earlier untrimmed recording study. The historical `process_audio.py` benchmark recreates the local trial encodings used by that worksheet. Its build outputs now stay in `.codex-tmp/audio/legacy/`. The old `browser_verify.mjs` targets the earlier pre-account lesson UI.

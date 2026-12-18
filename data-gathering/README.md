# BAYA handwriting collection

A standalone browser collector for 63 Baybayin classes and 17 curriculum words. It runs without Expo, a BAYA account, a recognition model, a cloud database or the learning app. The Node server serves only the collector's public files. Samples stay in the collecting browser.

## Run

Use Node.js 22 or newer. From PowerShell, run these commands.

```powershell
Set-Location C:\BAYA\data-gathering
npm ci
npm start
```

Open [the local collector](http://127.0.0.1:4176/). Stop the server with Ctrl+C. The server reads assets at startup, so restart after editing. For collection only, `npm ci --omit=dev` installs just the ZIP library, fflate.

For a phone or tablet on the same trusted Wi-Fi, start the server with LAN access.

```powershell
npm start -- --lan
```

Open the printed LAN address on the device. To use a different port, set `$env:PORT='4177'` before startup. Keep the same browser, address, port and protocol to return to the same stored collection.

- On loopback or HTTPS, wait for **Offline ready** on first load. The service worker caches the UI, registry, ZIP code and all 63 images. Use a dedicated origin at the site root if putting HTTPS in front of the server.
- Plain HTTP on a LAN can collect locally while the page stays open. Reloading on a phone generally needs the server connection. Downloads are created on the device that collected the data.
- Browser storage can be cleared or evicted. Use a regular browser profile and export after each participant. Anyone with access to this profile can review its sessions. Keep archives private.
- The app never uploads samples. The server has no upload endpoint and does not serve `exports/`, tests, repository files or browser databases.

## Collection workflow

1. On first use the app generates an anonymous writer code and session. In **Sessions**, generate a new ID for each different writer. For a returning writer use their exact previous code, including case, and start a new session. Resume an existing session to continue its draft. Save the code separately when working across devices. Avoid names, emails or contact details.
2. Choose **Character**, **Whole word** or **Word in boxes**. Select a target. **Guided** shows a pale reference behind the ink. **Independent** keeps the reference beside the prompt and hides it inside the writing area. Only the box layout retains cell dividers. Rotate a narrow phone to landscape for longer words.
3. Choose a pen width and an optional collection category. Width can change between strokes. Taps create dots. All strokes are retained, including extras, incorrect marks and interrupted strokes. Undo removes the most recent stroke. Clear retries the same prompt. Save or clear before changing the prompt or mode.
4. **Draft saved** indicates the completed strokes were written to IndexedDB. **Save** stores a sample and keeps the target. **Save & next** advances one prompt in registry order and wraps. A new sample starts with an unspecified category. The original five-per-class goal counts up to 315 character samples in each session, spanning all modes and categories. Additional samples are allowed. Word progress counts distinct prompts.
5. **Review** displays only the active session. Open an image to set its category, observed class or token IDs, visual validity and stroke validity. Leave unknown fields blank or uncertain. For example, an observed word can be entered as `a so_su`. Delete requires confirmation. A review never changes the prompt, ink, stroke coordinates or sample ID.
6. **Export** downloads a session ZIP or all saved sessions in the current browser. Drafts are excluded. The browser chooses the download folder. The optional `exports/` folder is ignored by Git. ZIP creation uses memory, so prefer individual sessions on low-memory devices.

## Recovery and visual sources

Recovered by reading Git objects on `feature/data-collection` at `a3aa3c80e6e64d29b9478ce39df1c9cdb6e5f10a`. The branch also exists at `github/feature/data-collection`. No checkout or dependency on the learning tree is needed.

| Historical source | Reuse |
| --- | --- |
| `apps/mobile/src/recorder/strokeRecorderLogic.ts` | Ported recorder transitions, monotonic elapsed time, dot support, undo and trace validation in `src/recorder.js`. Added pointer details and retained segments that leave the visible area. |
| `packages/shared-types/src/index.ts` and `apps/mobile/src/services/datasetManifest.ts` | Recovered ordered class list, five-attempt progress, schema 2 character fields, file naming and metadata in `src/protocol.js`. |
| `apps/mobile/src/services/datasetExport.ts` and `src/data/baybayinReferenceImages.ts` under the historical mobile app | Reused ZIP layout, current-session scope and explicit class-to-PNG lookup. Browser storage replaces native SQLite and filesystem calls. |

**Missing asset** — No supplied Gavino TTF, OTF, WOFF or WOFF2 file was found. The archived collector used PNGs. The release APK's embedded fonts are icon sets. Font registration and font character map verification remain unavailable. No system Baybayin typeface or synthesized marks are used.

- **59 Gavino PNGs** are byte-for-byte copies from `Gavino_Baybayin_PNG/Gavino Baybayin Characters SMALL`. Vowels use A, IE and OU. Consonants use the A, IE, OU and x artworks for inherent vowel, upper kudlit, lower kudlit and virama respectively. Traditional D/R uses the DR series. The P series uses the same PA form as the curriculum. Complete artwork is scaled uniformly.
- **Four modern R guides** (`r`, `ra`, `re_ri`, `ro_ru`) come from the historical collector's `apps/mobile/assets/baybayin-guides`. They are marked **Legacy R** in the UI and `collector-a3aa3c8` in the dataset. Gavino authorship is unverified for these four. Filter by `referenceSources` when a study requires a single artwork source.
- `assets/registry.json` snapshots the class order and base/modifier pairs in `apps/mobile/public/assets/models/baybayin/labels.json`. It includes the source names, hashes, Unicode lookup values and 17 examples from `apps/mobile/content/baybayinCharactersData.ts`, tokenized as in `modules/wordRecognition/language.ts` (`lesson-modern-1`). Unicode is metadata only. At startup the server checks each PNG's SHA-256, and the browser decodes all references before enabling capture.
- The icon is copied from BAYA's `assets/branding/app/favicon.png`. The collector uses the learning app's cream, dark brown and orange palette.

## Project files

```text
data-gathering/
  assets/
    baya.png
    guides/               63 original PNG files named by registry ID
    registry.json
  src/
    app.js                prompts, sessions, review and progress
    dataset.js            records and ZIP generation
    pad.js                pointer capture and ink layer
    protocol.js           recovered class registry and export helpers
    recorder.js           recovered stroke state and validation
    storage.js            IndexedDB transactions
    style.css
  exports/                optional local archive location
  tests/                  registry and browser tests
  index.html
  server.js
  worker.js
  package.json
  package-lock.json
  README.md
```

## Dataset contract

Each download has a timestamp and random UUID. The sample UUID is shared by `sampleId` and the legacy `attemptId`. Insert-only records and a session revision check prevent silent replacement. A stale tab pauses collection. Reload it to resume the committed session.

```text
BAYA_dataset_<epochMs>_<uuid>.zip
  attempts.json              schema 2 character records with raw strokes
  words.json                 schema 3 word records with raw strokes
  manifest.json              combined metadata with imageUri and strokeUri
  metadata.json              per-session progress and archive totals
  registry.json              ordered labels, provenance and curriculum tokens
  images/attempt_<uuid>.png
  strokes/attempt_<uuid>.json
```

- Character-only readers can use `attempts.json` and `imageUri`. For single-session exports, legacy `attemptCount` and `imageCount` describe characters. Use `totalSampleCount`, `totalImageCount`, `wordCount` and `sessions` for mixed exports. One-based ordinals are assigned per session and target. Deletions can leave gaps. No previous device database is automatically imported.
- Each record includes `participantId`, `sessionId`, `captureVersion`, first touch `capturedAt` (UTC), submission `createdAt` (epoch ms), `sampleCategory`, `collectionMode`, `layoutMode`, `referenceSources`, canvas and PNG dimensions, device scale, width and duration. The top-level `strokeWidth` is the first width. Use each stroke's `strokeWidth`, `pointerType`, `interrupted`, `startedAtMs`, `endedAtMs` and ordered points for analysis.
- Points use raw logical pixels from the top left, x right and y down, plus `t` in milliseconds since first touch and browser-reported pressure. The first point has t=0. Duration includes pauses across draft recovery. Geometry is locked at first contact. To map points to PNG pixels, multiply x by `imageWidth/canvasWidth` and y by `imageHeight/canvasHeight`. Excursions beyond the canvas can have out-of-bounds points. The bitmap clips at its physical edges.
- Both word layouts capture a single genuine handwritten surface. `targetWord` and `canonicalTokens` describe the prompt. `boxes` gives logical cell rectangles for boxed words. Strokes may cross boxes and cells may be empty. No segmentation, token ownership or correctness is inferred.
- Each sample starts `unreviewed` with null observations and validity flags. A category is a collection annotation. Require explicit human observations and suitable validity criteria for supervised labels. Split by `participantId` across sessions before deriving model inputs, pairs, templates or augmentations.
- The saved PNG contains black ink on opaque white at the capture bitmap size. Export copies those bytes unchanged. Preserve raw ZIPs and keep model-specific preprocessing in a separate location.

### Device-independent coordinates

Re-export any saved session to include normalized fields in `attempts.json`, `words.json` and each `strokes/attempt_<uuid>.json`. The exporter uses the canvas dimensions from first contact, independent of the screen or pixel density at export time. Original PNGs and raw measurements stay intact.

| Field | Calculation |
| --- | --- |
| Point or box `normalizedX` | x / canvasWidth |
| Point or box `normalizedY` | y / canvasHeight |
| Sample and stroke `normalizedStrokeWidth` | strokeWidth / min(canvasWidth, canvasHeight) |
| Box `normalizedWidth`, `normalizedHeight` | width / canvasWidth, height / canvasHeight |

The canvas runs from (0, 0) at top left to (1, 1) at bottom right. Off-canvas points can exceed that range. Timing, pressure and stroke order are unchanged. A 6 px pen on a 300 px square and a 12 px pen on a 600 px square both have normalized width 0.02. When plotting rectangular word samples, retain the original aspect ratio. Use the normalized values directly without dividing them again.

## Verification

`npm test` runs registry and protocol checks plus Chrome integration tests using an installed Google Chrome. To include WebKit, use the following commands after a full `npm ci`.

```powershell
npx playwright-core install webkit
$env:TEST_WEBKIT='1'
npm test
```

An existing compatible WebKit executable can be selected with `$env:WEBKIT_PATH`. Tests use disposable browser contexts and ephemeral ports. They cover guide integrity, mobile layouts, mouse, emulated touch and pen, draft recovery, offline reload, session boundaries, duplicate protection, review, deletion, and the contents and pixels of downloaded archives. Physical-device handwriting feel and mobile download behavior still require field verification.

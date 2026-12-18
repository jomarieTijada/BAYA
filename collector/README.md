# BAYA Android collector 1.4.1

This is the original landscape data-gathering app from `feature/data-collection` at `a3aa3c8`, with updated tracing references and paired raw and normalized exports. The untouched source and original APK are in `../data-gathering-original/`. The browser collector and learning app are separate projects.

## On the phone

Use **Submit** to review your ink. **Retry** discards the candidate. **Done** saves its original PNG and timed strokes locally. The original history, retake, five attempts per class and progress controls work as before. **Export Data** opens the system share sheet for the active session. Choose a destination to keep the ZIP. Export before resetting the session.

The device-independent pen width is 12/350 of the shorter canvas edge. Guides preserve their proportions. The reference, borders and crosshairs are presentation layers. Only recorded ink goes to the two image renderers.

## ZIP contents

| Path | Contents |
| --- | --- |
| `attempts.json` | Original canvas-local points, elapsed times, logical dimensions, device scale, labels, pen width, source and paired file paths |
| `images/attempt_<id>.png` | Original ink-only image saved by the collector, at the original rounded logical canvas size |
| `normalized/strokes/attempt_<id>.json` | x divided by original width, y divided by original height, width as a fraction of the shorter edge, original stroke order and millisecond timing |
| `normalized/images/attempt_<id>.png` | 224 × 224 black-on-white rendering of the full handwriting surface |
| `metadata.json` | Session progress, image counts, normalization rules and exporter version |

The origin is the top left. Points can extend beyond [0, 1] if a pen leaves the pad. The normalized PNG fits the full canvas, with white padding for non-square inputs. The export keeps relative ink size, placement, errors, disconnected marks and taps. It does not crop to ink bounds or use the recognition model. The requested character remains a prompt. Review fields start unverified.

Both representations use the same attempt ID. Use `imageUri`, `normalizedImageUri` and `normalizedStrokeUri` in the raw record to find them. Normalization runs at export, so existing saved attempts in the active session can also be exported with it. Their original images remain unchanged. For pre-1.4 samples the exporter reconstructs pen width with the previous 4–18 logical pixel limits and records a legacy guide source. Any old marks missing from both the image and the stroke log cannot be recovered.

## Reference provenance

`apps/mobile/assets/baybayin-guides/selected_sources.json` lists every original file, modifier and SHA-256 digest. There are 59 unmodified Mini Gavino PNGs, including the supplied upper and lower kudlit and X virama forms. A supplied installable font was unavailable. Modern `r`, `ra`, `re_ri` and `ro_ru` keep the original collector's artwork. The screen labels those four as **Legacy R guide**. The 63-class order is unchanged.

## Build and verify

Use the collector directory as the workspace root. The Android build uses Node 22, JDK 21 and the Android SDK with API 36 and NDK 27.1.12297006. The postinstall script adapts a single Expo 57.0.14 Android bridge call to the locked Worklets 0.12.1 API inside the collector's local dependencies. From PowerShell on a fresh checkout, run

```powershell
Set-Location C:\BAYA\collector
npm ci
npm run typecheck
npm test
npm run apk
```

For later builds, run `npm run apk` from this folder. The script runs Expo prebuild if the native project is missing, builds with Gradle, checks the application ID and version, and copies the ARM64 APK to `C:\BAYA\collector\BAYA_DATA_GATHERING_v1.4.1.apk`. If the Android dependencies are cached, `npm run apk -- --offline` also works.

The Windows Gradle script shortens a generated CMake directory for the Android SDK's Ninja path limit. The application ID is `com.anonymous.mobile`, version code 3. As with the original research build, the Expo Android template uses a development signing certificate. Keep it for internal use. For an in-place upgrade, check the signing certificate against the installed version and use Android's **Update** action. Uninstalling or clearing app storage would remove saved samples.

Tests exercise the original recorder and collection protocol, verify all reference hashes and use the Skia CPU backend to inspect PNGs and ZIPs with synthetic input. The storage and sharing boundaries are simulated in the export test.

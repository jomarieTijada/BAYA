# BAYA V4 phone test

In the web preview, select **Words** in the **Lessons** header, then choose **Character boxes**, **Whole word**, or **Write freely**. All modes are unscored. Use a test learner. The regular release keeps the entry and diagnostics disabled.

## Android over USB

With one authorized Android phone attached, run from the repository root in a separate PowerShell session. The dedicated preview is already built locally. Repeat the export after code changes or if the temporary folder has expired.

```powershell
$env:BAYA_WEB_OUTPUT_DIR = Join-Path $env:TEMP 'baya-word-mobile-v4-1213'
$env:EXPO_PUBLIC_BAYA_WORD_PREVIEW = '1'
npm.cmd --prefix apps/mobile run export:web -- --output-dir "$env:BAYA_WEB_OUTPUT_DIR"
$env:BAYA_QA_PORT = '5074'
adb reverse tcp:5074 tcp:5074
node scripts/serve-dist.mjs
```

Open **http://127.0.0.1:5074** in Chrome on the phone. After testing, stop the server with Ctrl+C, run `adb reverse --remove tcp:5074` and close this PowerShell session.

- **Character boxes** — For BATA, fill box two first. Check, then fill only box one. Verify that box two remains intact.
- **Whole word** — Try KAIBIGAN in portrait and landscape. Vary sizes and gaps naturally. Try late marks and close neighbors. Ambiguous boundaries should prompt a spacing retry.
- **Write freely** — Try a familiar word and an unlisted sequence. Check that rejected ink shows no reading and that free writing adds no history.

## Capture a failure

Before editing, rotating or leaving the screen, expand **Test diagnostics**. Colors show proposed stroke groups. Each group lists its raw token, predicted modifier, zero-based stroke IDs, bounds when available, scores and structural result. An ambiguity flag means ownership is unresolved. Raw predictions do not override the final assessment.

Choose **Save JSON** or **Copy JSON** with the writer’s permission. Files contain handwriting. Store them privately. The report omits profile IDs and uses relative touch times. To replay locally, pass the parsed `input` to `recognizeWord` in the web test harness. Free writing has a null prompt and assessment.

[Emulated touch results](../verification/word-recognition/v4-phone-diagnostics-20261213.json) cover small screens and local downloads. Physical testing and independent evaluation remain pending.

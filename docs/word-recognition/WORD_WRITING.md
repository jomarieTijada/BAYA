# BAYA word writing

[Word practice](../../apps/mobile/app/learner/word-practice.tsx) unlocks in the web app after the active learner finishes all eleven topics in the four approved modules. Both the Lessons menu and direct links use the [same eligibility check](../../apps/mobile/modules/wordRecognition/gates.ts). Incomplete learners return to Lessons. Development and explicit preview builds allow early access for testing.

Guided and whole-word practice save local feedback without awarding quiz points or coins. Free writing has no target, grade or saved attempt. The preview flag below is only for development and should be unset in a normal export.

## Try it on Android

Connect one unlocked Android phone by USB, enable USB debugging and authorize the computer. Use a new PowerShell window in Windows. Check that `adb devices` shows one authorized device. Port 5104 gives this preview its own browser origin, so it will not use a learner signed in on another port.

### PowerShell window 1

```powershell
Set-Location C:\BAYA
adb devices
node apps/mobile/scripts/select-model.mjs --check
if ($LASTEXITCODE) { throw 'Check the selected model before building' }
$env:EXPO_PUBLIC_BAYA_WORD_PREVIEW = '1'
$env:BAYA_WEB_OUTPUT_DIR = Join-Path $env:TEMP 'baya-word-notebook-preview'
$env:BAYA_QA_PORT = '5104'
npm.cmd run export:web --workspace=apps/mobile -- --output-dir "$env:BAYA_WEB_OUTPUT_DIR"
if ($LASTEXITCODE) { throw 'Preview export failed' }
Remove-Item Env:EXPO_PUBLIC_BAYA_WORD_PREVIEW
adb reverse tcp:5104 tcp:5104
node scripts/serve-dist.mjs
```

Keep the server running. This verifies the current model selection and exports the preview outside the normal distribution directory.

### PowerShell window 2

```powershell
adb shell am start -a android.intent.action.VIEW -d http://127.0.0.1:5104/ -p com.android.chrome
```

1. Open BAYA as a learner. The existing login and Lessons screens can ask for landscape. Choose **Lessons → Words** and a practice card. Verify that the activity stays in landscape when it enters fullscreen.
2. In **Character boxes**, try BATA. Write only BA and tap **Analyze**. If BA passes validation, the review opens on the missing TA. Tap **Retry** and verify that BA remains in its box. Write TA and check again.
3. Return to **Lessons → Words** and select **Whole word**. Tap the full word to open its guide. Review the Baybayin cards and tap the speaker buttons where available. Close the guide and verify that the same word and handwriting remain. Use the question mark to show the tracing reference. Only **Next word** after a correct check advances to another word.
4. Write BA twice for BATA. Tap **Analyze**. If BAYA separates and recognizes both characters, the review opens on position 2. Tap **1** and **2** to inspect your strokes. Verify that both tabs hide the answer, guide and confidence percentage. Close the layer and reopen **Results** to check that the ink is unchanged. Tap **Retry** to keep BA and rewrite TA.
5. Turn the phone upright. Fullscreen Android Chrome should keep the canvas in landscape. If the browser refuses the lock, turn the phone sideways to dismiss the rotation prompt. Verify that every tracing example fits on the page. Try switching apps during a stroke and verify that a new gesture starts a separate line.
6. In **Write freely**, enter a word and choose **Read**. Only a fully validated reading should show candidates. Check the absence of a target or score. Switch languages in BAYA settings and repeat.
7. For an installed PWA test, install from Chrome and let BAYA finish preparing offline resources. Open practice, disconnect USB, disable networking, and check another word. Reopen the installed app offline and retry. Restore networking afterward. Browser-only use with a warm model and an installed PWA restart exercise different paths.

Stop the server with Ctrl+C. Reconnect the phone and remove the port mapping.

```powershell
adb reverse --remove tcp:5104
```

## How the notebook works

- [WordPaper](../../apps/mobile/components/learner/writing/WordPaper.tsx) measures the drawing surface independently of its controls. The writing activity always fills the app viewport. Mobile browsers with a recent tap can also hide browser controls. The top bar uses the character lesson’s toolbar, icons and primary action. On narrow screens it wraps into two rows. The header centers the whole word over the canvas, with equal margins on both sides of the screen. Tap the word to see its syllables, glyphs and recordings. Tap **Analyze** to open the review layer. Choose a different activity from Lessons.
- [Notebook geometry](../../apps/mobile/modules/wordRecognition/notebook.ts) centers all tracing examples on the visible canvas. Ink coordinates use the measured surface. Recognition rescales the line to 320 units high, preserving its aspect ratio.
- [Character review](../../apps/mobile/components/learner/writing/WordReview.tsx) shares the character lesson’s feedback bubble, confidence display and mascot. It opens on the first character that needs practice. Failed reviews use numbered tabs and display the learner’s own strokes. Guide glyphs, character labels and confidence appear in the review only after the word passes. When the strokes cannot be assigned reliably, the layer shows the whole line. Retry preserves matched groups when possible. Each new analysis checks the complete word.
- Word practice preloads the same local model as character practice. The current profile loads the four reference images for a predicted character together. A freehand retry reuses a validated prediction only when the model, position and all normalized pixels match. Segmentation, stroke ownership, detached marks and grading are rechecked. The cache is scoped to one exercise and cleared on reset or exit.
- [WritingCanvas](../../apps/mobile/components/learner/writing/WritingCanvas.tsx) measures CSS pointer coordinates against the element bounds and measures pointer bounds on pointer down. The SVG view box displays the relevant region at a uniform scale. The browser handles device pixel density. Guides and tracing images are separate layers. [Point sampling](../../apps/mobile/content/writingEngine.ts) accounts for the aspect ratio so short horizontal movements remain distinct.
- At check time, only unused horizontal margins are trimmed. All original paths and taps go to the [existing recognition service](../../apps/mobile/modules/wordRecognition/service.ts). Continuous writing supplies no prompt to segmentation. The service recaptures each group separately. Character boxes use the existing field cache. [Practice evidence](../../apps/mobile/modules/wordRecognition/practice.ts) records whether a tracing hint was used.
- [Guide and results](../../apps/mobile/components/learner/writing/WordPanels.tsx) and [controls](../../apps/mobile/components/learner/writing/WordControls.tsx) use BAYA's tokens, recordings, glyphs and mascot. [The root layout](../../apps/mobile/app/_layout.tsx) uses the shared landscape guard for all three writing modes. The lesson inventory has 17 examples, no approved glosses and no KABUTIHAN mapping. Pronunciation is available for individual sounds where a recording exists.

## Verification

In an Android Chrome replay at 780 × 360, the review appeared 494 ms after Analyze for two BA shapes in BATA and 30 ms after Analyze for a short invalid mark. The timer stopped when the review mounted, before the fade completed. These are individual timings after opening the activity. Longer words, device load and model startup can change them. Neither failed review displayed an answer or a confidence percentage.

On Android Chrome, the BATA guide and both speaker buttons kept the same position and dimensions across 156 frames during BA and TA playback. Desktop Chrome also exercised a simulated 1.3-second playback delay. The [loading indicator](../../apps/mobile/components/ui/PendingIndicator.tsx) fades in after 180 ms inside the speaker button. With reduced motion enabled, three stationary dots appear instead. [Timing tests](../../apps/mobile/components/ui/__tests__/PendingIndicator.test.tsx) cover quick playback, slow playback, quiz actions and topic navigation.

The original preview verification covered 1,280 Jest tests across 108 suites, six offline worker tests and a 482-asset offline package. It predates the curriculum unlock. The current [eligibility tests](../../apps/mobile/modules/wordRecognition/__tests__/gates.test.ts) cover complete, partial, empty and locked curricula. The [route tests](../../apps/mobile/modules/wordRecognition/__tests__/wordPractice.test.tsx) also check a locked direct link.

Run these from a fresh PowerShell window.

```powershell
Set-Location C:\BAYA\apps\mobile
npx.cmd tsc --noEmit
npm.cmd test -- --runInBand wordRecognition WritingCanvas WritingPracticeScreen LandscapeGuard
node --test scripts/offline-worker.test.mjs
npm.cmd test -- --maxWorkers=2 --silent
```

The [notebook tests](../../apps/mobile/modules/wordRecognition/__tests__/notebook.test.ts) cover approved mappings, layout sizing, geometry, ink at both edges and taps. [Route tests](../../apps/mobile/modules/wordRecognition/__tests__/wordPractice.test.tsx) cover retries, unavailable recognition, profile changes and submission guards.

Before the guide revision, Chrome automation checked all three modes in English and Filipino at the 12 sizes below plus 576 × 320 and 720 × 540. It also exercised pan versus draw, arrows, late taps, cancellation, undo, clear, the guide, the top toolbar and rotation. The connected Android phone stayed in fullscreen landscape at 780 × 360 CSS pixels across all three writing modes. Touch events were automated. Human finger comfort and stylus feel still need hands-on review.

The selected V6 profile was `ocr_validity_snn_ssim_spatial_topology`. An initial BATA replay produced low confidence and missing ink, and the screen requested a retry. A separate test paired BA and TA from previously validated local samples to exercise successful validation, selective retry, off-screen recognition and ungraded offline reading. These checks demonstrate the UI paths and do not estimate general handwriting accuracy. The Android offline test used the loaded model. Desktop Chrome also reloaded the cached app offline in standalone emulation and read BATA again.

## Screenshots

The latest desktop Chrome replay covers [a wrong second character](../verification/word-writing/review-wrong.png), [retained BA](../verification/word-writing/review-keep.png), [successful BATA](../verification/word-writing/review-whole.png) and [the longer KAIBIGAN prompt](../verification/word-writing/review-long.png). The older layout screenshots below predate the single-page canvas.

The pale characters are tracing hints. The screenshots use the approved examples and contain no learner records.

| Layout | Screenshots |
| --- | --- |
| Narrow browser layout tests | [320 × 568](../verification/word-writing/320x568.png) · [360 × 800](../verification/word-writing/360x800.png) · [390 × 844](../verification/word-writing/390x844.png) · [430 × 932](../verification/word-writing/430x932.png) |
| Landscape phone | [568 × 320](../verification/word-writing/568x320.png) · [640 × 360](../verification/word-writing/640x360.png) · [844 × 390](../verification/word-writing/844x390.png) |
| Tablet | [768 × 1024](../verification/word-writing/768x1024.png) · [1024 × 768](../verification/word-writing/1024x768.png) · [Guide for a longer word](../verification/word-writing/long780.png) |
| Desktop | [1280 × 720](../verification/word-writing/1280x720.png) · [1366 × 768](../verification/word-writing/1366x768.png) · [1920 × 1080](../verification/word-writing/1920x1080.png) |
| Other views | [BATA](../verification/word-writing/bata.png) · [Character boxes](../verification/word-writing/boxes.png) · [Word guide](../verification/word-writing/guide.png) · [Filipino](../verification/word-writing/fil-Mga-kahon-320.png) · [Free writing](../verification/word-writing/eng-Write-freely-320.png) |

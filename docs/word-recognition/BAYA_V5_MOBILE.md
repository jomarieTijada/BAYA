# BAYA V5 mobile development candidate

This records the original integration. See [the subsequent application validation study](BAYA_V5_VALIDATION.md) for the current development profile and OCR floor.

18 December 2026 • [Browser measurements](../verification/word-recognition/v5-development-20261218.json) • [Model registry](../../apps/mobile/model-bundles/registry.json)

**Keep V4 as the production fallback.** Both V5 profiles accepted the approximate incomplete E/I sketch and several edited drawings that V4 rejected. The active development choice remains Profile A. No release flag, model weights, thresholds, reference sets, curriculum, rewards policy or scored word gates were changed. Netlify production builds explicitly select V4. No deployment was performed.

## Reproduce or roll back

Run from `C:\BAYA` in PowerShell. Select one configuration before building.

| Selection | Command |
|---|---|
| V5 A, development default | `node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim` |
| V5 B, notebook policy | `node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_spatial` |
| Complete V4 fallback | `node apps/mobile/scripts/select-model.mjs v4` |

Stop the previous preview server before rebuilding. Run this after selecting the desired model. Use a USB-debugging Android phone authorized for ADB.

```powershell
$env:EXPO_PUBLIC_BAYA_WORD_PREVIEW = '1'
$env:BAYA_WEB_OUTPUT_DIR = Join-Path $env:TEMP 'baya-phone-preview'
$env:BAYA_QA_PORT = '5074'
npm.cmd run export:web --workspace=apps/mobile -- --output-dir "$env:BAYA_WEB_OUTPUT_DIR"
if ($LASTEXITCODE) { throw 'Preview export failed' }
adb reverse tcp:5074 tcp:5074
if ($LASTEXITCODE) { throw 'Connect and authorize the Android phone' }
node scripts/serve-dist.mjs
```

Open [the USB preview](http://127.0.0.1:5074) on the phone. Close old BAYA tabs and installed-app windows, reopen the preview and finish offline preparation for the new build before disconnecting. Reuse the same origin and keep learner storage intact. For a regular export omit the preview variable. The existing web/PWA runtime is required for handwriting.

## What changed

- `apps/mobile/model-bundles/registry.json`, per-bundle hash lists, `scripts/select-model.mjs`, `ml/bayaActiveModel.json` and `ml/bayaBundle.ts` select the complete runtime contract and imports. The selector checks actual bytes, conversion metadata, labels, embedding lengths and reference associations. Run `node apps/mobile/scripts/select-model.mjs --check` to verify the selection. The export command also runs this check.
- Under `apps/mobile/public/assets/models/baybayin/`, V4 retains its existing paths and V5 has its own `v5-hybrid/` subdirectory. The original root TFLite file is intact. The single-head V5 baseline is archived in `apps/mobile/model-bundles/v5-resnet18-only/`. Its isolated WASM smoke test produced finite logits. It cannot supply the embedding required for grading. Earlier assets remain in `ml/models/` and `ml/rollback/models/baya/`. The source notebooks, PyTorch checkpoints and historical reports were left in place.
- `ml/bayaModel*`, `bayaClassLabels`, `writingRecognition`, `bayaPreprocessing`, `characterFrame`, `handwritingShape`, `inkTips`, `recognitionReliability` and the renamed `referenceBank.ts` share the chosen contract. V4 retains its branch and E/I checks. V5 skips them. `content/writingMastery.ts`, learner presentation and quiz input handling reject invalid results, hide wrong predictions and invalidate stale checks. V5 attempts record their profile. Rewards and achievements retain previous scoring methods.
- The word service, evidence, diagnostics and practice history keep the group and a null validated position for No Class. The dictionary only sees a complete reliable sequence. Unchanged guided fields can be reused within the same model, policy and geometry. Free writing remains ungraded.
- The export worker includes only the active model assets and keys the cache by bundle and profile. The browser harness, word replay, regression fixtures, ML, database and PWA tests cover the changes.

## Notebook cross-check

The workspace notebook and downloaded copy have identical SHA-256 hashes. The root model matches the hybrid export. The configuration named `selected_policy` is B. A uses `validation_metrics.ocr_snn_ssim`. The notebook's historical regression table reports 99.05% acceptance of positive examples for both, and 0.62% and 0.97% false acceptance for A and B. These figures use reused historical sessions and synthetic proxies.

The exported ZIP omits the notebook's private 120-case conversion inputs. The notebook reports full agreement on those inputs. For an independent implementation check, the notebook's inference-only class and functions from cells 9, 13, 14, 19 and 22 (zero-based) were used with the matching PyTorch checkpoint on 35 existing PNGs. The resulting [fixture expectations](../../scripts/testing/handwriting/fixtures/v5-notebook-results.json) include normalized ink hashes, logits, embeddings and per-policy results for the predicted class. No training ran. The browser also checked mismatched targets separately.

The input is float32 NCHW [1,3,160,160]. Learner-only paths are captured at 512, composited onto white, bounded using all ink, padded and resized once with the notebook's bilinear transform. The verified signatures map output_0 to logits (tensor 89) and output_1 to the unit embedding (95). Both have 64 elements. Only logits receive softmax. Index 63 rejects without template matching, as does a V5 target mismatch. The 63 known labels retain their original order.

Each reference compares its own embedding and translated template. Both profiles use bounded translation before foreground Gaussian SSIM. Fusion is half the clamped SNN score plus half the mapped SSIM. A requires 0.74. B requires 0.72 and all four exported spatial limits on the same template. The highest-fusion passing template wins. Neither profile retries with the other.

## Results and limits

| Development replay | A | B |
|---|---:|---:|
| Notebook ink hashes, predicted labels and decisions | 35/35 | 35/35 |
| Known reference OCR and acceptance | 63/63 | 63/63 |
| Historical paths accepted / falsely rejected | 12/12, 0 | 12/12, 0 |
| Altered paths falsely accepted | 6/16 | 8/16 |
| Connected additions rejected | 2/6 | 1/6 |
| Detached crosses rejected | 2/2 | 2/2 |
| Missing bars rejected | 0/2 | 0/2 |
| Missing virama or misplaced kudlit rejected | 4/4 | 4/4 |
| Duplicated kudlit rejected | 2/2 | 1/2 |
| Line, cross and zigzag classified No Class | 3/3 | 3/3 |
| Raw whole-word exact sequences, CER | 17/17, 0/48 | 17/17, 0/48 |
| Whole words accepted | 16/17 | 16/17 |
| Guided words accepted | 14/17 | 16/17 |
| Invalid guided and whole-word controls accepted | 0/16 | 0/16 |
| Median reference recognition, desktop WebGPU | 116 ms | 96 ms |

All five scale, position, thickness and proportion PNG controls passed. Thirteen of 35 PNGs produced No Class, including all seven phone screenshot crops. The clean mobile A was recognized but failed similarity. The existing phone crops are imperfect reproductions, unsuitable for estimating true No Class recall. V4 accepted all 12 original paths and zero of their 16 edits. The V5 mobile false accepts warrant independent review before release. No thresholds were tuned against these examples.

Profile A retried GATAS at fusion 0.7366. B retried MATA because extra ink fraction 0.2900 exceeded 0.2625. Both preserved a middle No Class gap between BA and TA. Mobile browser emulation exercised English and Filipino, portrait and landscape, selective retry, JSON download, offline free writing and 17-stroke KAIBIGAN at 320 pixels wide. All 519 offline assets were verified. Guided and continuous BATA passed after model disposal with the server blocked. No physical phone was available for this run.

Run `node scripts/testing/verify-v4.mjs` after each selection. The existing harness dispatches by active bundle. Run `node experiments/word-recognition/v4-replay.mjs` with the [existing paired inputs](BAYA_V4_IMPLEMENTATION.md). Set `BAYA_VERIFY_OFFLINE=1` and point `BAYA_WEB_OUTPUT_DIR` to the matching export for the offline replay. Use `node experiments/word-recognition/v4-phone.mjs` for the isolated browser interaction test.

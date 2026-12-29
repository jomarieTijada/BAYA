# Verification and rollback

[Study](README.md) · [Baseline snapshot](baseline.json) · [Final file hashes](changes.json) · [Run inventory](runs.json) · [Prior audit](../handwriting-audit/README.md)

## Environment and scope

The underlying revision is `8cce24dff21a34f639aabbdd991b9f4faac33259` on the existing dirty working tree. The baseline records 110 source hashes, the previous summary, both source archives, preprocessing configuration and all 243 selected asset hashes. This study preserved local edits and used ignored scratch directories for captures, votes, individual results and exports. No model selection was written. The active V6 model SHA-256 is `db8240a2c94abf6568f9128ad017123b9aad73ef9e908dfc5b933c41b2ee595e`. Reference embeddings JSON SHA-256 is `674b373e59a49160a37e41decc8e2a7d79fa421d3f7615692e77cd5a8e079a84`.

The model cache key covers the selected assets, capture profile, policy and topology limits. It cannot describe all runtime code. The baseline and final source hashes bracket this work. The active probe began before the selector gained the optional capture argument. Its default pixels and grading were checked against the archived replay. Use the source hashes together with the Git revision to identify these diagnostic snapshots.

## Executed checks

| Check | Observed result |
|---|---|
| Mobile type check and ESLint over the changed app modules and tests | Passed |
| Architecture | 433 mobile sources, zero violations |
| Mobile Jest | 1,464 passed in 123 suites |
| Python | 7 ML, 5 prior audit, 5 optimization, 23 review and 20 V7 tests passed |
| Node | 8 optimization tests passed |
| Model contracts | All eight registered grade-capable V4–V6 profiles generated validated, in-memory snapshots. The separate V6 trial also passed. Active selection verified unchanged |
| Review and training | Local Playwright fixture passed, export had zero reviewed rows of 5,310. CPU synthetic optimizer, checkpoint reload and ONNX parity passed. Both study notebooks executed |
| Chrome | Paired WebGPU core and capture runs, all-class Playwright app paths and four emulated viewports, both word probes, spatial and topology regression checks |
| Offline | Active build exported and 464 assets verified on physical Chrome WebGPU, desktop Chrome WebGPU and forced desktop WASM |

The mobile and desktop integration harnesses bundle application services with esbuild. The offline check registers the generated worker, verifies the manifest, disposes the compiled model and makes the localhost host return 503 before scoring TA from a normalized reference. The harness also exercises missing/corrupt model and reference assets, blank input and preservation of an unresolved middle word unit. This tests model reinitialization under host failure. It does not test an entire signed-in session, physical airplane mode, a manually entered word, every screen or a newly installed app after a phone reboot.

### Device results

Each row uses direct inference on 236 pre-normalized references spanning 59 classes. Latencies exclude capture, UI and most policy work. The final phone was a USB-authorized Samsung SM-S911B, Android Chrome, emulator flag 0, 1080 × 2340, density 480. Only this phone was physically tested. DPR and orientation variations were desktop emulation.

| Runtime | Median ms | p95 ms | Max embedding L2 error | Cold offline TA |
|---|---:|---:|---:|---|
| Samsung before changes, WebGPU | 47.22 | 51.35 | 1.30 × 10⁻⁶ | Pass |
| Samsung final, WebGPU | 48.08 | 51.68 | 1.30 × 10⁻⁶ | Pass |
| Desktop final, WebGPU | 48.64 | 75.30 | 1.58 × 10⁻⁶ | Pass |
| Desktop final, forced WASM | 67.92 | 104.52 | 2.27 × 10⁻⁶ | Pass |

The fallback check hides navigator.gpu before the app imports and asserts that the actual backend is wasm. The separate [core timings](overview.csv) are affected by concurrent browser work. Active external median/p95 capture-through-decision was 95.7/196.3 ms, trial 126.7/221.8 ms. Neither a speed improvement nor a latency guarantee follows from these runs.

The selected model package totals 46,384,501 bytes, including the 45,252,064-byte model and 647,648 bytes of reference PNGs. The trial shares the same assets, for zero added model bytes. The previous 464-asset export reported 109,261,273 bytes and the fresh export `baya-pwa-833d976a4ffbb448` reported 109,263,358, a 2,085-byte increase. The working tree has unrelated edits, so the manifest difference cannot be attributed exclusively to recognition code.

CDP reported phone JS heap used before module import, after reference checks and after offline reload of 0.16, 4.48 and 4.01 MB. Backing storage after checks and reload was 11.71 and 51.05 MB. After checks, desktop WebGPU showed 4.74 MB JS heap and 8.05 MB backing storage. WASM showed 4.29 and 74.20 MB. These snapshots fluctuate with garbage collection and omit device GPU memory. They are neither peak process memory nor isolated model allocations. See [raw aggregate counters](runs.json) and [bank size estimates](dataset.md).

### Oracle separation

The original V6 Python fixture and all historical assertions remain intact. The verification harness explicitly selects the exported spatial model in memory for `BAYA_V6_ORACLE`. All 118 cases passed, including exact normalized ink, NCHW bytes, label, decision and applicable reference index. Maximum absolute errors were 0.00001336 or less for logits and 0.00002003 or less for the validity logit.

The [topology v1 expectations](topology-v1.json) are regression signatures captured and then replayed in a fresh browser. They cover winner, pass, reason, reference vetoes and alignment parameters. The 118 inputs preserved labels and decisions, with three changed winners. Five additional external gains exercise aligned matches and require the same winning template to pass topology. These expectations detect drift and do not certify handwriting validity. Do not regenerate them to absorb a failing run.

## Reproduction

Use PowerShell from the repository root with the existing locked workspace dependencies, Chrome, Python 3.12, Node 22 and the [research environment](training.md). Point NODE_PATH to the directory containing the installed Playwright module if needed. Use separate clean shells for different harness modes. Avoid concurrent builds in the same output directory. Keep original data, reviewer outputs and individual inference traces private.

1. Retain the hash-matched December 27 inputs under `tmp/recognition-audit-20261227/{frozen,replay,external}`, each containing `common.jsonl` and `v6-final-topology.json`. Retain the locally generated `tmp/v6/oracle.json`. The [prior instructions](../handwriting-audit/README.md) cover replay creation. Exact archive ordering is required. Never regenerate data inside the historical folders.
2. Use [dataset instructions](dataset.md) to inventory the two original ZIPs in Downloads, materialize the local queue and run the browser fixture. Stop reviewer sessions before changing the queue. The new notebook joins source sessions by class and stroke fingerprint. Preserve reviewer files separately. The [V7 instructions](training.md) cover that notebook and its opt-in fixture tests.
3. Reproduce the app and Python checks.

```powershell
node apps/mobile/scripts/select-model.mjs --check
node node_modules/typescript/bin/tsc --noEmit --project apps/mobile/tsconfig.json
npm.cmd run check:architecture --workspace=apps/mobile
Push-Location apps/mobile
node ../../node_modules/eslint/bin/eslint.js application/characterActivities application/wordRecognition presentation/components/learner/writing/WritingPracticeScreen.tsx presentation/components/learner/writing/__tests__/WritingPracticeScreen.recognition.test.tsx ml/writingRecognition.ts scripts/select-model.mjs
Pop-Location
npm.cmd test --workspace=apps/mobile -- --maxWorkers=2 --silent
python scripts/testing/handwriting/optimization/pairs.py
foreach ($dir in 'ml/tests','scripts/testing/handwriting/audit','scripts/testing/handwriting/optimization','ml/review') {
  python -m unittest discover -s $dir
  if ($LASTEXITCODE) { throw "Test failure in $dir" }
}
node --test scripts/testing/handwriting/optimization/*.test.mjs
```

4. Generate paired evidence. The probe appends to matching completed batches and checks the input, probe and configuration headers. For a fresh run, use an isolated copy with empty desktop and trial result folders. The report reads those two folder names. The selector arguments below apply only in memory.

```powershell
$env:BAYA_OPTIMIZATION='external-png,replay-png,frozen-png,external-capture,replay-capture,frozen-capture,external-core,replay-core,frozen-core'
node scripts/testing/verify-v4.mjs
$env:BAYA_OPT_RUN='trial'
$env:BAYA_OPTIMIZATION='external-core,replay-core,frozen-core'
node scripts/testing/verify-v4.mjs v6-final ocr_validity_snn_ssim_spatial_topology relative-pen-v2
Remove-Item Env:BAYA_OPT_RUN,Env:BAYA_OPTIMIZATION
node scripts/testing/handwriting/audit/paths.mjs tmp/recognition-audit-20261227 --optimization
$env:BAYA_WORD_PROBE='1'
node scripts/testing/verify-v4.mjs
node scripts/testing/verify-v4.mjs v6-final ocr_validity_snn_ssim_spatial_topology relative-pen-v2
Remove-Item Env:BAYA_WORD_PROBE
node scripts/testing/handwriting/optimization/lessons.mjs
python -m nbconvert --execute --to notebook --inplace --ExecutePreprocessor.timeout=240 ml/notebooks/BAYA_V6_Optimization.ipynb
```

Each private JSONL contains the split-local index, geometry, target, variant, decision and reason. Successful inference adds hashes, confidence, validity, top three, embedding and timings. Core rows clearing OCR include per-template spatial comparisons. Shape and topology exist only when evaluated. A zero-extent case has no tensor, latency or prediction. The trial and active core sets use the same row IDs. Source dimensions and DPR accompany the local pairs. Capture MAE uses the runtime or medium control. File digests identify the particular run, including nondeterministic timing fields.

5. Run the oracles, export, desktop offline tests and phone test.

```powershell
$env:BAYA_V6_ORACLE='tmp/v6/oracle.json'
node scripts/testing/verify-v4.mjs
Remove-Item Env:BAYA_V6_ORACLE
$env:BAYA_TOPOLOGY_ORACLE='tmp/v6/oracle.json'
node scripts/testing/verify-v4.mjs
Remove-Item Env:BAYA_TOPOLOGY_ORACLE
$env:BAYA_WEB_OUTPUT_DIR="$PWD\tmp\baya-opt\web"
npm.cmd run export:web --workspace=apps/mobile -- --output-dir "$env:BAYA_WEB_OUTPUT_DIR" --max-workers 1
$env:BAYA_VERIFY_OFFLINE='1'
$env:BAYA_REPORT_MEMORY='1'
node scripts/testing/verify-v4.mjs
$env:BAYA_FORCE_WASM='1'
node scripts/testing/verify-v4.mjs
Remove-Item Env:BAYA_FORCE_WASM
```

Connect the authorized physical device by USB. Unlock it, accept the host debugging prompt and have Chrome available. With one phone connected in the same shell, run the following. If several are present, set the intended serial explicitly. The harness uses a fresh local origin, forwarding and a dedicated Chrome tab. A passing run must name the backend, complete 236 references, preserve the unresolved middle unit and verify the offline inference.

```powershell
adb get-state
adb shell getprop ro.product.model
adb shell getprop ro.kernel.qemu
$env:BAYA_ANDROID_SERIAL=(adb get-serialno).Trim()
node scripts/testing/verify-v4.mjs
Remove-Item Env:BAYA_ANDROID_SERIAL,Env:BAYA_VERIFY_OFFLINE,Env:BAYA_REPORT_MEMORY,Env:BAYA_WEB_OUTPUT_DIR
```

## Selection and rollback

The active key remains `v6-final-306fae950ecb018e`. The experimental key is `v6-final-79866da20551fa0d`. To validate the trial without writing files, run the snapshot command below. Only in an explicitly authorized isolated build, omit `--snapshot` to materialize that selection. Never distribute the unapproved profile. The complete trial profile is reconstructed from already verified assets.

```powershell
node apps/mobile/scripts/select-model.mjs --snapshot v6-final ocr_validity_snn_ssim_spatial_topology relative-pen-v2 | Out-Null
```

For a future rollback, select **one** intended version. The first command restores the original active V6 capture and policy. The others are historical alternatives. Then run the integrity check, rebuild the offline export and start a fresh application session. Do not layer a previously built service worker over another selection.

```powershell
node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology
# Historical alternatives
# node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial
# node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_spatial
# node apps/mobile/scripts/select-model.mjs v4 v4
node apps/mobile/scripts/select-model.mjs --check
```

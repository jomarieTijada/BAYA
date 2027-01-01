# Local activation, private preview and rollback

**PASS** for the selector checks, both V6 profiles, V4 and V5 Hybrid. V5 ResNet18 Only remains an archived classifier without grading support. V7A is restricted to local evaluation. No external release was made.

## Restore the original V6 topology selection

Run in PowerShell after stopping the development server. Preserve learner storage.

```powershell
Set-Location C:\BAYA
node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial_topology collector-train-medians-v1
node apps/mobile/scripts/select-model.mjs --check
```

Expect `v6-final-306fae950ecb018e`. The selector updates the model, profile, labels, preprocessing, inference contract, references, capture policy and cache identity together. Restart Metro with `npm run web --workspace=apps/mobile -- --localhost --clear` or rebuild the intended local export. Close old tabs and reopen the rebuilt app. Verify the new offline package before disconnecting. Do not clear learner data or reopen a previously built V7A preview expecting V6.

Other rollback options follow. Choose one selection, verify it, and restart.

```powershell
node apps/mobile/scripts/select-model.mjs v6-final ocr_validity_snn_ssim_spatial
node apps/mobile/scripts/select-model.mjs v5-hybrid
node apps/mobile/scripts/select-model.mjs v4
node apps/mobile/scripts/select-model.mjs --check
```

Both local and Netlify exports use the active selection and require its verified files. With V7A selected, `npm run build` includes the V7A runtime in `apps/mobile/dist`. Use `preview:v7a` for a separate local preview with `NETLIFY` and `CI` unset. No production approval is implied for any model.

## Install or verify the private package

The current workspace is already provisioned. A clean checkout intentionally lacks private assets. With the same authorized download folder, run this import only when provisioning the model.

```powershell
Set-Location C:\BAYA
$qa = 'scripts/testing/handwriting/v7a'
python "$qa/import.py" "$HOME\Downloads\BAYA_V7A_Standard_20261229T075554_722767Z\BAYA_V7A_Standard" "$HOME\Downloads\BAYA_V7A_ResNet18_SNN_SSIM_Structural.ipynb"
```

The importer checks the original manifest digest and every source and destination. If a file differs, keep the differing source for investigation. A mismatch stops selection. Never edit checksums to force activation.

```powershell
Set-Location C:\BAYA
node apps/mobile/scripts/select-model.mjs v7a-standard
node apps/mobile/scripts/select-model.mjs --check
npm run preview:v7a --workspace=apps/mobile
```

Expect `v7a-standard-800dd6ff89d5dbaf standard`. The build writes only to `apps/mobile/.v7a-preview` and verifies its offline manifest. Do not publish that folder. Use a loopback preview, never a LAN or tunnel. The static preview must be served with cross-origin isolation for SQLite. The automated checks below provide the server and headers.

## Recheck Android Chrome

**PASS** on a physical SM-S911B using a local ADB connection. Enable USB debugging on the intended device, authorize this PC, keep Chrome open and connect one phone. The following commands reuse this workspace's private test fixtures and Python packages. [Verification setup](../verification/BAYA_V7A_VALIDATION.md) explains how to rebuild them on a new machine.

```powershell
Set-Location C:\BAYA
$qa = 'scripts/testing/handwriting/v7a'
$env:PYTHONUTF8 = '1'
$env:PYTHONPATH = (Resolve-Path 'tmp/v7a-check/deps').Path
adb devices
$env:BAYA_ANDROID_SERIAL = (adb get-serialno).Trim()
if ((adb -s $env:BAYA_ANDROID_SERIAL get-state) -ne 'device') { throw 'Select one authorized phone' }
node apps/mobile/scripts/select-model.mjs --check
if ($LASTEXITCODE) { throw 'Selection failed verification' }
python -u "$qa/replay.py" --phone
if ($LASTEXITCODE) { throw 'Device replay failed' }
python -u "$qa/phone_ui.py"
```

The first script opens local Chrome, runs one validation vector per known class and records timings in ignored `tmp/v7a-check/v7a-standard-phone.jsonl`. The second script uses the exported worker and a fresh loopback tab. A disposable profile supplies account and lesson prerequisites in memory. It submits BA for target A, checks retry and absence of an achievement, retries A, then checks the recognized label. The device uses a controlled 844 × 390 viewport for the UI test. Drawing and taps are automated. Personal sign-in, physical touch quality and sensor rotation are outside that test. Scripts close the QA tab and release their ADB port mappings.

## Offline preparation and restart

```powershell
Set-Location C:\BAYA
$env:PYTHONUTF8 = '1'
$env:PYTHONPATH = (Resolve-Path 'tmp/v7a-check/deps').Path
python -u scripts/testing/handwriting/v7a/offline.py
```

This uses installed desktop Chrome in a temporary profile. It prepares the local package with `BAYA_PREPARE`, verifies every asset and confirms readiness, closes Chrome, stops the server and relaunches the same profile offline. It checks character and word recognition, portrait and landscape layouts, and retry with the exported writing screen. During normal use, wait for the entire package to report ready before going offline. If a refresh is interrupted, reconnect to the same trusted local origin and repeat preparation. Never recover by manually mixing cache entries or deleting the learner database.

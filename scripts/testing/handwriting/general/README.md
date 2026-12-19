# Generalized validation replay

Run from the repository root with the workspace dependencies, desktop Chrome, Python 3.10+, NumPy (1.22+), OpenCV, scikit-image and jsonschema. Use a fresh private scratch directory for every version of the code. Keep recordings, masks, paths, private archives and individual model outputs out of source control. The scripts rely on assertions, so run Python with assertions enabled.

The archived configuration and dataset are external inputs. Verification uses the checked-in V4 and hybrid V5 bundles, the local test oracle and the same app preprocessing, inference and validation modules. The replay starts Chrome on localhost. Leave `BAYA_ANDROID_SERIAL` unset for desktop verification. Stop at any failed command. Interrupted browser runs can resume with identical code, input digest and bundle key.

## Build and calibrate

```powershell
$tools = 'scripts/testing/handwriting/general'
$base = Join-Path $env:TEMP ("baya-study-" + [guid]::NewGuid())
$select = 'apps/mobile/scripts/select-model.mjs'
$verify = 'scripts/testing/verify-v4.mjs'
$archive = "$env:USERPROFILE/Downloads/BAYA_DATASET.zip"
$config = "$env:USERPROFILE/Downloads/BAYA_V5_NoClass_SNN_SSIM_Research_Candidate/reports/run_config.json"
python -m unittest discover -s $tools -p "test*.py"
python "$tools/cases.py" $archive $config $base
python "$tools/supplement.py" $base

foreach ($selection in 'v4','ocr_snn_ssim_local') {
  if ($selection -eq 'v4') { node $select v4 }
  else { node $select v5-hybrid $selection }
  node $select --check
  foreach ($dir in $base,"$base/supplement") {
    $env:BAYA_GENERAL_AUDIT = $dir
    node $verify
    if ($LASTEXITCODE) { throw 'Browser replay failed' }
  }
}
Remove-Item Env:BAYA_GENERAL_AUDIT
python "$tools/extract.py" $base validation
node "$tools/light.mjs" $base validation
python "$tools/study.py" $base
python "$tools/portable.py" $base
```

The first replays cache raw model and reference evidence for both splits. Only validation rows enter feature selection. The two frozen files record the calibration digest and grid. Compare the selected portable limits with `apps/mobile/ml/generalizedLimits.json` before scoring. A different selection requires a new experiment. Never copy holdout values into the profile.

## Verify the frozen configuration

```powershell
foreach ($split in 'test','regression') {
  python "$tools/extract.py" $base $split
  node "$tools/light.mjs" $base $split
}
node $select v5-hybrid ocr_snn_ssim_generalized
node $select --check
$env:BAYA_GENERAL_AUDIT = "$base/direct"
node $verify
Remove-Item Env:BAYA_GENERAL_AUDIT
python "$tools/report.py" $base "$base/report.json"
$env:BAYA_VERIFY_ALL_FORMS = '1'
$env:BAYA_V5_REPORT = "$base/forms.json"
node $verify
Remove-Item Env:BAYA_VERIFY_ALL_FORMS, Env:BAYA_V5_REPORT
```

The report checks bundle IDs, split isolation, sample counts, frozen limits, free and prompted decisions, and individual replay alignment. It fails if any F decision disagrees. The three band edits to unmodified E/I are reported as ambiguous. The screenshot probes are centerline approximations with no review labels.

## Word and offline checks

Use the paired and synthetic 596-word manifests and assets described in [the V4 implementation](../../../../docs/word-recognition/BAYA_V4_IMPLEMENTATION.md) under the temporary directory. These 17 train-derived diagnostic words are separate from the historical character test. The app bundle and service worker must use the same export folder.

```powershell
$env:EXPO_PUBLIC_BAYA_WORD_PREVIEW = '1'
$env:BAYA_WEB_OUTPUT_DIR = "$base/web"
npm.cmd run export:web --workspace=apps/mobile -- --output-dir "$env:BAYA_WEB_OUTPUT_DIR"
$env:BAYA_VERIFY_OFFLINE = '1'
$env:BAYA_V4_REPORT = "$base/words.json"
node experiments/word-recognition/v4-replay.mjs
python "$tools/checks.py" $base "$base/checks.json"
Remove-Item Env:BAYA_V4_REPORT, Env:BAYA_VERIFY_OFFLINE, Env:BAYA_WEB_OUTPUT_DIR, Env:EXPO_PUBLIC_BAYA_WORD_PREVIEW
```

## Restore development D

```powershell
node apps/mobile/scripts/select-model.mjs v5-hybrid ocr_snn_ssim_structure
node apps/mobile/scripts/select-model.mjs --check
```

Use `node apps/mobile/scripts/select-model.mjs v4` for the production fallback. Re-export after changing the selected model. See [the interpretation and limitations](../../../../docs/word-recognition/BAYA_V5_GENERALIZED.md).

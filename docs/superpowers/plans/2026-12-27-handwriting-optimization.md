# BAYA handwriting optimization implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Determine which capture and validation changes improve recognition without weakening evidence for grades.

**Architecture:** Keep production selection unchanged. Exercise the existing three-tier application in Chrome, persist only aggregate results and keep source material in private scratch. Separate training, diagnostic and future confirmation partitions.

**Tech Stack:** TypeScript, Expo 57, Jest, LiteRT, Chrome, Playwright, Python, scikit-learn, Jupyter and PyTorch.

**Spec:** User attachment “BAYA — Comprehensive Handwriting Recognition Optimization, Generalization, and Validation”, sections 1–28. [Prior audit](../../verification/handwriting-audit/README.md).

## Global Constraints

Preserve V4–V6, 59 canonical forms, No Class, approved references, 0.80 raw OCR, coherent same-reference gates and offline grading. No model promotion or false claims of expert review. Keep identifiable data local. Preserve the existing uncommitted working tree. Checkpoints are file snapshots, without staging unrelated files.

## Review Focus

- An undersized mark must fail before normalization even on a wide screen.
- A stationary mark must survive capture, with the whole body still required.
- An extra disconnected body must not bypass segmentation.
- No word or quiz answer can override a wrong first guess.
- A topology veto must remain visible even when a different reference passes.

## Tasks

1. [x] Record active assets, revision, preprocessing and local hashes in `docs/verification/handwriting-optimization/baseline.json`. Verify using `node apps/mobile/scripts/select-model.mjs --check` and compare the previous audit source hashes.
2. [x] Add paired capture probes in `scripts/testing/handwriting/optimization/`. Test that identical geometry gives the same ink and that taps survive. Compare PNGs and stroke variants in each class on each diagnostic collection. Save private gate evidence and measure the effect before considering changes.
3. [x] Validate archive integrity, participant and split provenance. Test unknown review status, duplicate detection and separation of analysts from human review. Build a local review queue and anonymous export.
4. [x] On fixed inputs compare OCR, validity, SNN, SSIM, spatial, topology and candidate capture. Test same-reference and confidence boundaries. Compute per-class metrics, uncertainty limits, words and figures using the raw replay in a runnable notebook.
5. [x] Write failing Jest tests for geometry and side-ink behavior in `apps/mobile/application/characterActivities/__tests__/`. Share eligibility checks with word input as supported. Keep unreviewed separation changes experimental. Run `npm.cmd test --workspace=apps/mobile -- --maxWorkers=2 --silent` and the architecture check.
6. [x] If early losses persist, prepare a reviewed-only V7 training notebook. Test that insufficient reviews and overlapping writers block training. Keep checkpoints in a new directory. Only train with sufficient verified data.
7. [x] Freeze the candidate with source and data hashes. Require a new confirmed participant partition for independent evaluation. Do not label old sessions as untouched.
8. [x] Preserve the spatial oracle. Add profile-aware assertions for winner and alignment, run desktop, fallback, offline and physical Chrome checks and verify selection again. Publish results, limitations, changed files and rollback commands in `docs/verification/handwriting-optimization/README.md`.

## Execution status

The [study](../../verification/handwriting-optimization/README.md) records the diagnostic runs, failed promotion criteria and local verification. The experimental profile is frozen for reproduction. No reviewed data or new independent participants were available, so handwriting training and confirmatory testing remain pending. Production selection is unchanged.

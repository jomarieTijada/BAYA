# BAYA word recognition implementation report

**Current status (December 7, 2026): deferred draft.** The learner app has no word-writing route or lesson entry. The archived [screen source](../../experiments/word-recognition/draft/word-practice.tsx.draft), recognition experiments and results are available for future work. The preview and release checks below describe the earlier implementation.

## Optimization results and release decision

**Keep word writing in preview.** The new freehand segmentation recovered four additional exact capture words and handled every historical invalid-crop failure. Mixed-source exact recognition fell by one word. The largest loss occurs even when the recognizer receives supplied character boundaries. All evaluation words here are synthetic compositions.

| Regression outcome | Capture, previous → refined | Mixed, previous → refined |
|---|---:|---:|
| Exact raw words | 75/85 → 79/85 | 3/85 → 2/85 |
| Token edits per 240 written units | 12 → 7 | 173 → 170 |
| Technical failures | 0 → 0 | 8 → 0 |
| Correct responses accepted | 73/85 → 74/85 | 1/85 → 1/85 |

The capture token error rate reached 2.92%, meeting the proposed 3% engineering target. Capture exact accuracy reached 92.94%, below the proposed 95%. The refined method separated shallowly overlapping character bodies, attached small detached marks only when the spatial rule found one candidate owner, and preserved ordered group evidence for skipped crops. All eight earlier mixed technical failures returned a neutral retry. Ordered reference boxes matched in 79/85 capture words and 69/85 mixed words. A synthetic proxy for ownership of detached mark components matched 56/59 on capture and 20/34 on mixed words. [Segmentation comparison](BAYA_SEGMENTATION_OPTIMIZATION.md)

With supplied crops the original model read 85/85 capture words and 3/85 mixed words exactly. It classified 625/630 capture characters, 58/521 GitHub characters, 1/40 Kaggle replacement characters and 69/69 original-BAYA fallback characters correctly. All 63 model indices agreed with the training manifest. Eight paired reference tensors agreed at every float. Stroke normalization raised mixed supplied-crop exact recognition to 7/85 and reduced capture to 55/85. The model and its preprocessing were retained. Independently reviewed annotations and writer-disjoint evaluation are needed before comparing a fine-tuned candidate. [Root causes](BAYA_WORD_RECOGNITION_ROOT_CAUSE_ANALYSIS.md) · [Mapping validation](BAYA_CLASS_MAPPING_VALIDATION.md) · [Preprocessing trials](BAYA_PREPROCESSING_ABLATION.md)

The 0.80 confidence gate yielded 77/85 definite decisions on correct capture words, including 74 correct accepts, and 5/85 on correct mixed words, including one correct accept. Pooled temperature scaling improved calibration on external characters but worsened it on capture. Raw Latin readings exactly matched 65/85 capture words. Dictionary candidates contained the written word in 79/85 capture and 2/85 mixed cases. IBON preserved EBON, EBUN, IBON and IBUN as possible readings. The expected word entered the separate scoring step after recognition. [Confidence study](BAYA_CONFIDENCE_CALIBRATION.md) · [Comparative results](BAYA_COMPARATIVE_EXPERIMENTS.md)

One of 134 incorrect or indeterminate controls was accepted when stray ink attached to the final character in BATA. All 108 unambiguously wrong controls avoided acceptance. On correct words, the system explicitly rejected 3/85 capture and 4/85 mixed responses. It requested a retry for another 8/85 and 80/85 respectively. [Control results](BAYA_NEGATIVE_RESPONSE_EVALUATION.md)

On desktop Chromium WebGPU, regression word processing took a median of 301 ms on capture (p95 666 ms) and 217 ms on mixed (p95 456 ms). The original eight mixed early failures had a median of 87 ms. The new pipeline made 234 successful character calls across 85 capture words and 243 across 85 mixed words. Ten degenerate mixed groups skipped inference. Warm isolated inference across both test inventories took 55 ms median and 89 ms p95. One integrated WebGPU cold model initialization took 5.89 s. The local lookup microbenchmark took a median 3.32 ms per 17,000 indexed queries. Per-word NLP time and peak memory were not isolated. For eight identical regression inputs, WebGPU median/p95 was 302/548 ms and WASM was 355/609 ms. All 14 matched backend inputs, including controls, gave identical raw tokens and decisions. These timings apply to this desktop and run. [Matched backend evidence](../verification/word-optimization/wasm/word-results.jsonl)

The default offline export contains 258 assets, totaling 113,679,919 bytes. Offline practice, restart and local history passed browser checks. The default export disabled the preview and redirected its direct URL to lessons. All 1,136 mobile tests passed. Genuine adult writers evaluated: zero. Physical Android devices attached: zero. Independent source-label review, cross-source recognition, genuine writer assessment, device testing and educational approval of word forms and feedback remain open. [Verification results](BAYA_WORD_RECOGNITION_TEST_RESULTS.md) · [Private pilot protocol](BAYA_GENUINE_HANDWRITING_EVALUATION.md)

## Initial implementation and historical baseline

BAYA now has a working local word-writing preview with guided character boxes and a continuous freehand canvas. Educational release remains pending. Two synthetic cohorts produced substantially different results with the same model and word list.

| Held-out synthetic cohort | Supplied crops, raw exact | Projection segmentation, raw exact | Confidence-gated correct decisions | Median projection latency |
|---|---:|---:|---:|---:|
| Original model capture sessions | 85/85 | 75/85 (88.2%) | 73/85 | 256.8 ms |
| Mixed-source isolated character images | 3/85 | 3/85 (3.5%) | 1/85 | 95.3 ms |

Each row covers 85 compositions, 17 known words and 240 reference tokens. Different crops can trigger different numbers of inference calls and early failures. A faster run can still produce a worse result. No genuine completed word, Grade 3 participant or physical Android device was evaluated.

## Where the errors occurred

With held-out capture-session characters, the model read every oracle sequence correctly. Projection recovered all ordered bounds in 75 cases. Its 12 token edits across 240 reference tokens yielded 5.0% TER. Of the 85 correctly composed prompts, 73 were accepted, three produced a differing-sequence decision, and nine produced a neutral retry. The hybrid recovered 70 complete sequences using paired strokes.

With mixed-source images, oracle crops alone yielded 163 edits across 240 tokens. Correct segmentation cannot resolve those recognition errors. Projection recovered the boundaries on 66 images and produced 173 token edits overall. Five correct prompts received a differing-sequence decision, 71 prompted a neutral retry, and eight reached a technical failure before recognition finished. All eight failing cases had isolated marks. Seven stopped at a one-pixel group, below the existing preprocessor's minimum visible ink. The remaining case stopped at a one-column group. The comparison does not isolate which differences in source style, label quality, scale or original acquisition explain the classifier's sensitivity.

The dictionary improved Latin readout where the raw written units were right. For the held-out capture composition `word-00063.png`, the model read `e_i, bo_bu, n`. The default Latin reading was *ebon* and the matching lesson spelling was *ibon*. The written sequence stayed identical. Conversely, BAYA read synthetic MATA as `ma, ta` in a BATA activity and returned a differing-sequence result.

## Implemented paths

- The word registry covers all 63 output indices. The local parser, concatenation, bounded alternatives, sequence-keyed dictionary lookup and Levenshtein alignment are exercised by tests.
- Guided mode reuses the writing component, toolbar, capture normalization and deployed model. Freehand mode segments at surface resolution before invoking the same model on individual character crops. The target is supplied only after recognition.
- The versioned, learner-scoped SQLite record stores question, mode, prediction evidence, assessment, timing, policy versions and creation time. Retry creates a new attempt ID. Replaying a stored ID is idempotent. A reload restores the latest submitted attempt. In-progress, unsubmitted strokes are transient.
- English and Tagalog feedback, curriculum prerequisites and offline progress are supported. The 17 vocabulary entries come from current lesson examples. No formal word question bank, Star award, achievement change or cloud handwriting backup was introduced.
- The preview flag is `EXPO_PUBLIC_BAYA_WORD_PREVIEW=1`. After completing the existing modules, open **Lessons → Word writing practice** in a preview build. The ordinary build keeps the preview closed. Formally graded word assessments, a rewarded completion flow, and validator-approved alternative sequences remain pending decisions.

## Evidence

[Comparative tables](BAYA_COMPARATIVE_EXPERIMENTS.md) include E1–E6, validation and test denominators, technical failures and latency. [Dataset and reproduction](BAYA_WORD_DATASET_DOCUMENTATION.md) documents both source inventories, split isolation, synthetic controls, and the private genuine-word evaluation entry point. [Research basis](BAYA_WORD_RECOGNITION_RESEARCH_BASIS.md) maps the three papers to the implementation. [Verification results](BAYA_WORD_RECOGNITION_TEST_RESULTS.md) document browser, database and regression checks.

The [segmentation panel](../verification/word-recognition/segmentation-panels.png) shows the QA word and ink mask across the top, with component centers, mark associations and ordered crops below. The matching [vector evidence](../verification/word-recognition/vector-cases.json) includes original model outputs and readings. It also captures an upper-marked guide misread as WE/WI. [Offline learner feedback](../verification/word-recognition/offline-bata.png) and the [persisted UI records](../verification/word-recognition/ui.json) show the separate scoring path.

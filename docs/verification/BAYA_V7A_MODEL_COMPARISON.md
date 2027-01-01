# BAYA V7A Standard compared with V6

**PARTIAL** for handwriting reliability. The integration reproduced the frozen decision rule. V7A accepted 184 of 589 external prompts, the same count as V6 spatial and 18 more than V6 topology. Its external macro F1 and modifier agreement were lower than V6. These unreviewed observations do not establish superiority or readiness for learners.

![Top-1 OCR and acceptance on reused diagnostics and screened external handwriting](v7a-standard/comparison.png)

## Paired original handwriting

**PASS** for coverage. The same source vectors and geometry went to each bundle in Chrome through its own preprocessing and classification service. Each was evaluated against the same prompted identity. V6 used collector-train-medians-v1. Comparisons cover the character service. Full-screen interaction and word segmentation are separate tests.

| Set | Selection | OCR top-1 | Macro P | Macro R | Macro F1 | Accepted | Modifier | Median / P95 ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Validation probes | V6 spatial | 59/59 | 1.0000 | 1.0000 | 1.0000 | 59/59 | 56/56 | 101.2 / 117.8 |
| Validation probes | V6 topology | 59/59 | 1.0000 | 1.0000 | 1.0000 | 59/59 | 56/56 | 108.8 / 131.2 |
| Validation probes | V7A Standard | 59/59 | 1.0000 | 1.0000 | 1.0000 | 59/59 | 56/56 | 96.8 / 123.2 |
| Reused diagnostic | V6 spatial | 588/590 | .9969 | .9966 | .9966 | 588/590 | 558/560 | 99.1 / 138.3 |
| Reused diagnostic | V6 topology | 588/590 | .9969 | .9966 | .9966 | 586/590 | 558/560 | 107.6 / 157.0 |
| Reused diagnostic | V7A Standard | 588/590 | .9969 | .9966 | .9966 | 584/590 | 558/560 | 89.0 / 122.2 |
| External | V6 spatial | 391/589 | .7110 | .6644 | .6375 | 184/589 | 444/560 | 82.7 / 138.8 |
| External | V6 topology | 391/589 | .7110 | .6644 | .6375 | 166/589 | 444/560 | 91.4 / 152.4 |
| External | V7A Standard | 393/589 | .6684 | .6678 | .6213 | 184/589 | 410/560 | 54.5 / 94.5 |

Precision, recall and F1 are unweighted averages over the 59 known labels with zero for undefined denominators. OCR is top-1 before rejection. Modifier agreement compares the top label's exported modifier with the prompt, excluding independent vowels and counting No Class as a miss. Latencies span a warmed model's recognition call through the service decision in desktop Chrome with mobile emulation. Different early-exit rates affect timing, especially on external data. These single runs do not measure drawing, UI rendering, cold startup or physical phone speed.

**PASS** for 59-class diagnostic coverage. Fifty-three classes had 10/10 accepted. BE/BI, DE/DI/RE/RI, DO/DU/RO/RU, LE/LI, NGE/NGI and SE/SI each had 9/10. Of the six misses, four failed validity and two were wrong identities. See the full per-class counts for [V7A](v7a-standard/v7a-standard.json), [V6 spatial](v7a-standard/v6-final.json) and [V6 topology](v7a-standard/v6-final-topology.json).

## Source separation

* **NOT TESTED** as training accuracy. The 3,245 training records supplied the notebook's frozen test generation context. No weight fitting or training accuracy measurement was performed.
* **PASS** for reconstruction of the validation probes. Of 590 original validation records, one per known class was used together with 52 synthetic structural probes and one No Class probe. These are conversion checks. They do not describe all validation records.
* **PARTIAL** for generalization from 590 diagnostic originals. These are reused provisional prompt labels. The exported temperature and policy were kept unchanged.
* **PARTIAL** for external evaluation. The authorized external archive contained 945 submissions. Sixty legacy R prompts were excluded. Six duplicate matches caused quarantine of a 295-record session. One further record was rejected by the loader. Secondary PNG and normalized-path checks left 589. No verified writer identity was available, so cross-split writer independence remains unknown. V7A rejected 405, comprising 48 No Class, 123 low-confidence, 77 wrong-identity, 153 validity and four reference failures.
* **NOT TESTED** for reviewed-valid false rejection, reviewed-invalid false acceptance or independent writer performance. Prompt labels alone cannot establish correctness. No threshold, reference or model changes were made in response to the external results.

## Controlled V7A checks

| Status | Group | Measured application result |
|---|---|---|
| PASS | Synthetic variations | 840/842 accepted. One low-density and one proportion variant failed. |
| PASS | Unambiguous width and size subsets | Thin 54/54, thick 54/54, small 55/55, large 56/56, off-center 55/55 |
| PASS | Stroke and canvas variants | Each of portrait, landscape, pen lifts, stroke order and reversed direction passed 59/59 |
| PARTIAL | Synthetic structural defects | 404/407 rejected. Three accepted (0.74%) across incorrect connection, major break and missing intersection. |
| PASS | Unrelated controls | 236/236 rejected. Top-1 No Class on 236 unrelated and 590 provisional originals had precision 1.00 and recall 1.00, with zero original false positives. |
| PARTIAL | Ambiguous edits | 52/431 accepted. No correctness label was assigned to this stratum. |
| PASS | Extra physical-coordinate controls | Small portrait, large landscape, reversed direction and sequence, and 3× pixel dimensions each passed 59/59. Stationary modifier taps passed 28/28. |
| PASS | Modifier controls | Zero accepts among 126 mismatches covering omitted, added or opposite marks, missing or added virama and a dash replacing the cross. |

The first five rows use canonical images produced by the pinned notebook when the case is synthetic. Ambiguous topology-changing variations stay separate. The [additional controls](v7a-standard/additional-controls.json) pass normalized vectors through the app renderer, using suitable transformations and different prompted identities for modifier mismatches. The three defect accepts are failures even though the historical conversion numbers agree. V6 has different preprocessing and no directly interchangeable V7A synthetic image protocol.

## Word service

**PARTIAL** across 242 composed cases. Every comparison used the recognition result before evaluating the expected token sequence. The same unchanged segmentation and release restrictions remain in effect.

| Input source | Guided exact | Continuous exact | Late marks | Tight | Wide | Mixed sizes |
|---|---:|---:|---:|---:|---:|---:|
| Frozen | 17/20 | 16/20 | 4/4 | 1/4 | 4/4 | 4/4 |
| Replay | 16/20 | 15/20 | 3/4 | 0/4 | 3/4 | 3/4 |
| External | 1/20 | 1/20 | 0/4 | 0/4 | 0/4 | 0/4 |

**PASS** for all 17 guided curriculum examples (48 characters) and the guided ten-character sequence. **FAIL** for exact continuous transcription of seven of the 17 examples and the ten-character sequence. Only 10/17 continuous lesson cases had exact stroke ownership. Tight spacing was especially difficult.

**PASS** for rejection of all 36 missing, extra and off-screen controls, plus the wrong-modifier and unresolved middle-group checks. The latter retained one unresolved position. No technical errors were reported. See [word counts, edit rates and ownership metrics](handwriting-optimization/words-v7a-standard.json).

**NOT TESTED** for natural whole-word handwriting from independent writers or a paired archival long-word replay. The word harness composes isolated original strokes, and the historical paired capture directory was unavailable. This is a scope limitation for word accuracy. Free writing remains ungraded.

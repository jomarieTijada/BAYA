# BAYA handwriting provenance and review

**Keep V6 frozen.** The available originals carry prompts and unreviewed status. There are zero independently confirmed valid, invalid or ambiguous drawings, zero independently verified writer links, and zero untouched final-test writers. Neither synthetic controls nor automatic screens supply those labels. The [inventory](dataset.json) and [archive ledger](dataset-sources.json) contain aggregate evidence. The queue and images remain local under ignored `tmp/baya-review/`.

## Sources and exclusions

| Collector archive | Sessions | Original | Removed R family | Retained | Per canonical prompt |
|---|---:|---:|---:|---:|---:|
| BAYA_NEW_DATASETS.zip | 15 | 4,725 | 300 | 4,425 | 75 |
| BAYA_DATASETS_new_real.zip | 3 | 945 | 60 | 885 | 15 |

The primary SHA-256 matches the V6 training configuration. Sorting nested names exactly as in training reconstructs P01–P15. These are **session aliases**. All 4,425 retained primary attempt records have a null participantId. The external field has one distinct non-null value across 885 rows. The V6 claim of separate participants rests on the owner's declaration. An export is insufficient evidence for identifying repeat writers.

We retained all 59 canonical labels. The gallery displays DA/RA (`da_ra`), DE/DI/RE/RI (`de_di`), DO/DU/RO/RU (`do_du`) and D/R (`d`). The canonical D/R mappings are unchanged. Legacy R prompts are excluded from this queue to match the V6 evaluation population. No guide artwork changed. V6 train has 3,245 originals in 11 sessions, validation 590 in two, and the previously examined holdout 590 in two. The last group and all external data are diagnostic only.

Across 5,310 retained rows, PNG decoding, finite vector coordinates, canvas aspect, timing order, point counts and available normalized pair metadata passed. These checks cannot detect a correctly paired drawing of the wrong character. The primary captures include 4,419 Gavino PNG guide records and six legacy guide records. Reported stroke width has 10th, 50th and 90th percentiles of 7.17, 7.20 and 8.15 canvas units. All 885 external rows lack stroke width, guide source and normalized asset fields. No reliably documented independent-writing stratum exists. The older cohort cannot isolate the effect of a guide, writer or device.

**Leakage.** Six primary training attempts recur in the third external session. Attempt ID, original PNG bytes, composited pixels, normalized pixels and aspect-preserving paths rounded to five decimals all agree. Each fingerprint identifies the same six pairs with no cross-label collision. The pairwise cosine screen on 32 × 32 area-downsampled V6 ink finds those same six pairs at 0.98, 0.99 and 0.995. Different transforms or repeated handwriting can evade this screen. We quarantine the third external session (295 rows) and six training counterparts. The 301 rows stay viewable for provenance review and cannot enter the adjudicated export. This leaves 3,239 possible training originals, 590 validation and 1,180 diagnostic before any human decision.

**Earlier sources.** Thirteen additional BAYA ZIPs in Downloads contain 21,809 manifest or collector rows before deduplication. These counts must never be added to the study sample. Two 4,410-row collector packages share all 4,410 image, stroke and ID fingerprints. A 2,835-row package entirely overlaps earlier archives. Three individual exports reproduce the external sessions. Two assembled image collections have 4,410 rows each and share 4,130 byte-identical images. Each attributes 3,978 rows to external handwriting and 432 to original BAYA. All 16 and 15 respective source groups span more than one supplied split. A source group need not identify a writer. Legacy inspection checks PNG decoding, label counts, available path and ID fingerprints and split manifests. It does not verify licenses, independence or validity. No legacy data were imported. The ledger uses SHA prefixes instead of dated filenames. Prior overlap follows sorted source order. Comparisons against primary and external use retained rows only. Unpacked copies and non-BAYA third-party archives were outside this ZIP inventory.

## Modifier screen and reference coverage

Treating the last stroke as a candidate mark, or last two as a virama, gives positive vertical separation on 946/1,050 above, 1,001/1,050 below and 311/1,050 virama primary prompts. External counts before quarantine are 159/210, 160/210 and 181/210. Insufficient stroke counts leave 0, 1 and 3 primary and 0, 0 and 2 external cases unmeasurable respectively. Pen order and connected writing can reverse this proxy. These counts never assign correctness or modify a label.

Every deployed PNG **uniquely matches a normalized V6 training image of its named class**. Each of 59 classes spans four different training sessions. Across 236 templates, median local skeleton diameter has 10th/50th/90th percentiles of 7.19/8.00/9.39 pixels. Bounding-box width/height is 0.92/1.14/1.43. Signed mark gap divided by total height is −0.071/0.091/0.232 where measurable. The 354 within-class embedding pairs have L2 distances 0.045/0.063/0.099. The audit reads deployed vectors in manifest order. It verifies PNG lineage without independently recomputing the vectors. Session diversity does not establish diversity of natural, expert-approved handwriting.

For a fixed prefix of the deployed bank, compare maximum cosine on the same reduced raster as the duplicate screen. Each cell reports median same-prompt similarity and the count with any other class at least as close. Each cohort contains 590 drawings from two sessions. This is a descriptive coverage diagnostic, independent of the production classifier and scoring gates.

| Templates per class | Validation | Reused holdout | External excluding overlap session |
|---:|---:|---:|---:|
| 1 | .630 / 184 | .658 / 168 | .351 / 462 |
| 2 | .663 / 170 | .691 / 145 | .395 / 435 |
| 3 | .680 / 151 | .712 / 137 | .411 / 427 |
| 4 | .696 / 128 | .726 / 123 | .428 / 420 |

Adding references also raises the median nearest *other* class similarity externally from .437 to .485. A more permissive match may therefore increase competing matches. No false-accept rate on expert-confirmed invalid drawings can be estimated. The current bank uses 647,648 PNG bytes and 468,556 JSON bytes. One uint8 ink plane and 64 float32 values per template require 6,102,016 bytes before runtime overhead. Each extra reference per label adds 1,525,504 bytes under that representation and one additional comparison per fully scanned class. End-to-end latency depends on caching, tensor allocation and early exits. This prefix study measures no mobile latency difference. Retain four references. For future work compare reviewed train-only medoids from distinct verified writers across width, proportion and modifier geometry, then measure paired error and device latency on locked validation writers before a single independent final evaluation.

## Local expert review

These steps reproduce the archived V6 audit. For the current 4,425-drawing collection, follow the [New_datasets review instructions](../../../ml/review/README.md). Add `--legacy` to the `ml.review.review` commands below to use the original queue and history.

Run from the repository root with Python 3.12, NumPy, Pillow, OpenCV, scikit-image, scikit-learn and threadpoolctl. The two named collector archives must be in the current user's Downloads. Existing private replay files in `tmp/recognition-audit-20261227` let the script stratify by SHA-checked original replay outcomes. Missing replay files leave those items unscored.

```powershell
python -m ml.review.inventory --legacy
python -m ml.review.legacy
python -m unittest discover -s ml/review -p 'test_*.py'
node ml/review/smoke.cjs
```

The optional browser smoke requires Node-resolvable Playwright and installed Chrome. It uses an isolated temporary fixture. Keep the private directory access-restricted, including backups. Each queue record links a pseudonymous participant, session and sample to immutable target, source fingerprints, PNG path and SHA-256, capture dimensions, normalized stroke coordinates, split and technical flags. Stop serving while regenerating or exporting. Never commit the working directory.

1. Launch `python -m ml.review.review --curator` for inspection by character with approved Gavino guides. Click one or more drawings and press A (Valid), D (Invalid) or S (Unsure). Arrows move and Z undoes a single or bulk action. Decisions save automatically. The status filters show this user's decisions in the current mode. Curator marks never enter expert consensus.
2. Needs Review prioritizes up to 24 samples per character using normalized stroke shape, similarity to other character groups, proportions, stroke count, mark geometry, recognition retries and source flags. These screens do not establish identity or validity. Use Unreviewed or All Samples to extend coverage. Prioritized samples cannot estimate population rates without accounting for sampling.
3. For independent review, assign each qualified expert a separate anonymous code. Launch `python -m ml.review.review --reviewer expert-A` and confirm once per server session. The mixed gallery hides prompts, guides, machine results and other people's decisions. Each key records an individual judgment. To contribute to detailed adjudication, use Details after a decision to identify the observed character including its modifier, and for invalid forms the relevant defect. Unrelated ink uses No Class. A quick decision alone never infers the observed character. Preserve `votes.jsonl` for previous read-only decisions and `gallery.sqlite3` for new actions and undo records. Close with Ctrl+C and relaunch with the same code to resume. Keep curator and expert roles independent.
4. A third independent reviewer resolves disagreements. Export requires two matching complete decisions. Ambiguous, unresolved and flagged rows remain excluded. Preserve raw votes. For future analysis report first-pair agreement, abstentions and arbitration counts before consensus, broken down by prompt, defect and writer.
5. Only after verifying writer identity, create private `tmp/baya-review/writers.json` mapping session IDs from the queue to anonymous writer codes. Link repeat sessions. Unknown writers remain excluded. Cross-partition identities halt export and require a fresh grouped split and training review. Run `python -m ml.review.review --export` to write local `adjudicated.json`. The current export is empty. Diagnostic records remain identified for exclusion by the V7 fit gate.

Reviewer and writer codes are case-insensitive. The server derives a SHA-256 review digest from sample, session and participant identifiers, prompt, image path and SHA-256, original stroke paths, canvas dimensions and partition. The exporter and V7 input gate check this binding. Missing or mismatched bindings invalidate the evidence. A curator must investigate any mismatch and obtain fresh review for changed records. The digest detects changes to the inputs but cannot authenticate a person or protect against coordinated edits to both files.

Future testing requires newly recruited, verified writers with all repeats and derivatives grouped. Counterbalance guided and unaided order by writer and device. Prespecify the sampling plan, acceptance and safety criteria, and precision target from a separate pilot. Estimate uncertainty by resampling writers and keeping paired model decisions together. Two diagnostic sessions per cohort cannot justify a population interval. Report valid, invalid, ambiguous, unreviewed and synthetic cohorts separately.

# Measurement definitions

- **Boundary success** requires the correct group count and an intersection-over-union of at least 0.5 for every corresponding ordered box. It does not establish individual mark ownership.
- **Token error rate** sums Levenshtein distances and divides by all reference tokens. Empty output incurs all reference deletions. Insertions can raise TER above 100%.
- **Raw exact word accuracy** divides identical whole sequences by all attempted words. Low-confidence top-one outputs are included. Confidence-gated educational decisions are reported separately.
- **Latin success** means either the default reading matches, or the indexed readout returns exactly one candidate matching the reference, according to configuration. Membership in a larger ambiguous set does not count as unique resolution.
- **Uncertainty and technical failures** each divide the corresponding status count by all cases. Neither is removed from the raw OCR denominator.
- **Educational acceptance** requires recognized status and exact agreement with an accepted sequence. For correct prompts report acceptance, differing-sequence decisions and retries separately. For incorrect prompts report false accepts, rejection and retries. The few scripted controls cannot estimate classroom rates.
- **Browser latency** covers grouping, crop preparation, sequential LiteRT inference and result assembly after image decoding. Oracle runs start from supplied crops. The cold model/runtime probe is separate. Neither normalized token similarity nor mean softmax estimates a calibrated probability of word correctness.

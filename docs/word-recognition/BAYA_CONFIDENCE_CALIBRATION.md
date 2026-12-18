# Confidence calibration

A single pooled temperature of 2.383 minimized negative log-likelihood over 262 development character predictions. Each source/class supplied at most two training-split images. Capture training images were seen by the classifier. These calibration results are exploratory.

| Source | Test N | Raw ECE | Scaled ECE | Raw Brier | Scaled Brier |
| --- | --- | --- | --- | --- | --- |
| capture | 630 | 0.007 | 0.105 | 0.014 | 0.033 |
| github_kmbandillo_hw | 521 | 0.529 | 0.161 | 1.291 | 0.994 |
| original_baya | 69 | 0.000 | 0.098 | 0.000 | 0.014 |
| kaggle_uploaded_s_replacement | 40 | 0.516 | 0.148 | 1.327 | 1.014 |

ECE uses ten equal-width confidence bins. Multiclass Brier sums squared probability errors over all 63 outputs. The coverage and reliability plots accompany the raw probabilities. The historical 0.80 character threshold remains in effect. Neutral retries are reported separately from differing-sequence decisions. Calibration changes probability interpretation without changing the top class. No common threshold or classroom risk level has been validated.

## Refined preview evaluation

| Source | Raw exact | Words with predictions | Mean word minimum | Mean word average | Mean minimum top-two margin | All heads agree fraction |
| --- | --- | --- | --- | --- | --- | --- |
| capture | True | 79 | 0.984 | 0.995 | 0.974 | 0.987 |
| capture | False | 6 | 0.651 | 0.734 | 0.535 | 0.667 |
| mixed | True | 2 | 0.804 | 0.932 | 0.651 | 0.500 |
| mixed | False | 83 | 0.398 | 0.610 | 0.207 | 0.205 |

Rates describe regression words with at least one classified crop. Head consistency and margin are diagnostic. A new threshold needs independent development and writer-disjoint evaluation.

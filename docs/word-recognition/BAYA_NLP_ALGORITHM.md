# From predictions to feedback

`language.ts` builds the registry in the shipped model order. The Unicode parser consumes one supported base followed by at most one supported mark. Filipino lookup uses the stored spelling for an existing lesson example. Recognition uses the raw top-one label of each ordered character.

For ᜊᜆ the parser returns `ba, ta`. Joining glyphs reproduces ᜊᜆ. Joining default readings gives *bata*. For two shared vowel units, `bo_bu, to_tu`, enumeration yields *boto, botu, buto, butu*. A dictionary can retain both *boto* and *buto* under a single sequence. These illustrate ambiguity and do not add either word to the teaching inventory.

Map lookup joins complete class IDs with a delimiter that occurs in no class. Construction is linear in total curriculum tokens. A lookup scans the query sequence once. Alternative generation retains at most 32 prefixes per step and exposes truncation. Exact index lookup is independent of this display limit. Unknown words have an empty candidate list. Multiple valid hits remain available.

`recognizeWord` accepts ink and geometry without a target. Only `evaluateWord` receives accepted sequences. It computes token-level Levenshtein distance, backtracks insertions, substitutions and deletions, and chooses the closest accepted sequence for feedback. Ties retain the first supplied spelling. Correctness requires zero distance on a recognized result. Similarity uses 100 × (1 − distance / max(lengths, 1)). Reordering incurs edits. The dictionary has no role in that decision.

The current character confidence threshold of 0.80 gates uncertain readings. Neither token similarity nor mean character probability estimates a calibrated probability of word correctness. Unsupported curriculum forms, insufficient ink, ambiguous segmentation and technical failures do not earn an incorrect assessment. The storage record retains raw top-one indices and probabilities, top-three alternatives, auxiliary decisions, normalized positions and ordered token evidence.

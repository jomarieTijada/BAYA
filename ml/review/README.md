# BAYA handwriting auditor

## Incorrect handwriting

Run `python -m ml.review.incorrect` to open the private auditor for `BAYA_INCORRECT_DATASETS.zip` in Downloads. The six sessions contain 1,770 canonical drawings (30 per character). Use `python -m ml.review.incorrect --aliases` for the remaining 120 legacy R prompts grouped under their shared D/R references. These queues have separate journals in `tmp/baya-review-incorrect` and `tmp/baya-review-incorrect-r`. Each launch prints a new local link. The original collection stays unchanged.

Judge each drawing against its prompt. **D** marks invalid, **A** marks valid, **S** marks unsure and **Z** undoes. Choose **Unreviewed** to include all remaining drawings or **All Samples** to see both pages per character. No judgments are inferred from the archive name.

Use `--verify` to check all cached images or `--export` to write a private decision list for the current curator. Add `--aliases` for the R queue. Separate identities are available with `--curator CODE` or `--reviewer CODE`. These exports do not create training supervision.

## Original handwriting

Run `python -m ml.review.review --curator` from the repository root. The first launch reads `New_datasets.zip` in your Downloads directory. It checks the original collection against the shared V7 manifest and builds a private queue in `tmp/baya-review-new`. Subsequent launches resume the same journal. Use `python -m ml.review.inventory` to verify the cached images.

The 15 collection sessions contain 4,725 drawings. Excluding 75 each of `r`, `ra`, `re_ri` and `ro_ru` leaves 4,425 drawings across 59 canonical classes. The four shared readings remain DA/RA, DE/DI/RE/RI, DO/DU/RO/RU and D/R. The V7 split has 3,245 training, 590 validation and 590 diagnostic drawings. Session IDs do not establish writer identity.

**Needs Review** prioritizes up to 24 drawings per character. **All Samples** shows all 75 over four pages. Use A for valid, D for invalid, S for unsure, Z to undo, and arrows to move. Select multiple drawings for bulk decisions in curator mode. Machine screening only changes review order.

Launch `python -m ml.review.review --reviewer expert-A` with a separate code per independent reviewer. Detailed votes require explicit identification. Only verified writer links in the private writers.json and sufficient independent evidence can produce adjudicated records. Curator marks stay separate.

Stop the server before exporting. Run `python -m ml.review.review --export` to save adjudicated.json and supervision.json in the current private folder. For experimental training with updated decisions, supply that supervision.json as SNAPSHOT in both New_datasets notebooks and leave EXTERNAL empty. Keep the same snapshot for both runs. This primary-only export does not enable reviewed mode.

The previous 5,310-drawing queue and its journal stay in `tmp/baya-review`. Use `python -m ml.review.review --legacy --curator` to reopen it. The initial import copies only decisions with a unique matching attempt, prompt, dimensions, image, strokes and partition. Further edits in the two collections remain independent. Keep both folders private and backed up.

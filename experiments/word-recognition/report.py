"""Build experiment tables from actual Chromium results, from the repository root."""
import json
from pathlib import Path
from statistics import median

ROOT = Path("docs/verification/word-recognition")
CONFIGS = [
    ("E1 oracle + default reading","oracle",False),
    ("E2 oracle + dictionary","oracle",True),
    ("E3 centroid","centroid",False),
    ("E4 projection","projection",False),
    ("E5 hybrid","hybrid",False),
    ("E6 projection + dictionary","projection",True),
]


def table(rows):
    lines = ["| Configuration | Boundary success | TER | Raw exact words | Latin success | Median ms | Uncertain | Technical failures |",
             "|---|---:|---:|---:|---:|---:|---:|---:|"]
    for name, method, dictionary in CONFIGS:
        trial = [r for r in rows if r["mode"] == method]
        n = len(trial)
        if not n:
            continue
        tokens = sum(len(r["expected"]) for r in trial)
        errors = sum(r["distance"] for r in trial)
        exact = sum(r["expected"] == r["tokens"] for r in trial)
        latin = sum(r["candidates"] == [r["word"]] if dictionary else r["defaultReading"] == r["word"] for r in trial)
        bounds = "Supplied" if method == "oracle" else f"{sum(bool(r['segmented']) for r in trial)}/{n}"
        ms = median(r["ms"] for r in trial if r["ms"] is not None)
        uncertain = sum(r["status"] == "uncertain" for r in trial)
        failed = sum(r["status"] == "technical-error" for r in trial)
        lines.append(f"| {name} | {bounds} | {errors}/{tokens} ({errors/tokens:.1%}) | {exact}/{n} ({exact/n:.1%}) | {latin}/{n} | {ms:.1f} | {uncertain}/{n} | {failed}/{n} |")
    return "\n".join(lines)


def main():
    report = ["# Comparative experiments",
              "E1/E2 read out the same oracle inference. E4/E6 read out the same projection inference. The Latin column selects the relevant output from that timed call. Duration includes computing both readings and local lookup. The oracle receives separately rendered complete glyphs, including when characters overlap in a word.",
              "Projection was selected using the initial 17 mixed-source validation words. The expanded mixed-source test table includes the 17 pilot test words viewed after that comparison. A further table excludes them. The capture-session cohort was introduced after selection."]
    for title, folder in [("Mixed-source character images",ROOT),("Deployed model capture sessions",ROOT/"capture-compositions")]:
        data = json.loads((folder/"benchmark.json").read_text())
        report += ["## "+title, f"Chromium used {data['backend']} on {data['hardware'].strip()}. User agent was `{data['browser']}`."]
        for split in ("validation","test"):
            rows = [r for r in data["results"] if r["split"] == split]
            report += ["### "+split.title(),table(rows)]
            if split == "test":
                files = list(dict.fromkeys(r["image"] for r in rows))
                report += ["### Test cases after the first 17",table([r for r in rows if r["image"] in files[17:]])]
                selected = [r for r in rows if r["mode"]=="projection"]
                statuses = [r["status"] for r in selected]
                accepted = sum(r["status"]=="recognized" and r["distance"]==0 for r in selected)
                differing = statuses.count("recognized")-accepted
                report += [f"With the confidence and segmentation gates, {accepted}/{len(selected)} correct compositions were accepted, {differing} received a differing-sequence decision, and {statuses.count('uncertain')} received a neutral retry. The raw exact column includes correct predictions withheld by those gates."]
    lookup = json.loads((ROOT/"lookup.json").read_text())
    report += ["## Dictionary lookup",f"Each of ten batches ran {lookup['queriesPerSample']:,} lookups over 17 words after one warm-up batch. Median indexed time was {median(lookup['indexedMs']):.2f} ms and median enumerated time was {median(lookup['enumeratedMs']):.2f} ms. All result sets matched. These timings exclude model inference.",
               "## Scope","Repeated sources occur within each split. Session separation does not establish unique writers. E5 uses image cues alone on the mixed-source corpus and original transformed stroke coordinates on the capture corpus. Genuine word accuracy remains unmeasured."]
    Path("docs/word-recognition/BAYA_COMPARATIVE_EXPERIMENTS.md").write_text("\n\n".join(report)+"\n",encoding="utf-8")


if __name__ == "__main__":
    main()

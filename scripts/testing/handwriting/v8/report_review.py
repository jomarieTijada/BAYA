"""Summarize paired local replays without exporting ink or inferring missing quiz data."""
import csv
import json
from collections import Counter
from pathlib import Path

folder = Path('output/phone_debug/recheck')
labels = json.loads(Path('apps/mobile/model-bundles/v8/labels.json').read_bytes())
classes = labels['classes'][:59]
negative = {'branch', 'extra_stroke', 'broken', 'missing', 'loop', 'hook', 'curves', 'scribble',
            'wrong_target', 'missing_mark', 'duplicate_mark', 'misplaced_mark', 'wrong_mark'}


def read(path):
    with path.open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def write(name, rows):
    with (folder / name).open('w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def paired(rows):
    transitions = Counter((r['before'], r['accepted']) for r in rows)
    assert all({a, b} <= {'True', 'False'} for a, b in transitions)
    added = transitions['False', 'True']
    lost = transitions['True', 'False']
    kept = transitions['True', 'True']
    return dict(n=len(rows), before=kept+lost, after=kept+added, added=added, lost=lost)


phone = read(folder / 'phone.csv')
controls = read(folder / 'controls.csv')
history = read(folder.parent / 'all_v8.csv')
original = {r['key']: r for r in history if r['mode'] == 'practice'}
assert len(phone) == len(original) == len({r['id'] for r in phone}) == 247
for row in phone:
    prior = original['P'+row['id']]
    assert prior['target'] == row['target'] and prior['pred'] == row['pred']
    assert (prior['gate'] == 'accepted') == (row['before'] == 'True')
    assert abs(float(prior['raw']) - float(row['raw'])) < 1e-6
assert len(controls) == 2174 and {r['target'] for r in controls} == set(classes)
groups = dict(phone=phone, primary=[r for r in controls if r['kind'] == 'primary'],
              incorrect=[r for r in controls if r['kind'] == 'incorrect'],
              synthetic_negative=[r for r in controls if r['kind'] in negative])
assert [len(rows) for rows in groups.values()] == [247, 590, 295, 699]
by_class = []
for label in classes:
    entry = dict(target=label, modifier=labels['families'][label][1])
    for group, rows in groups.items():
        stats = paired([r for r in rows if r['target'] == label])
        entry.update({group+'_'+k: v for k, v in stats.items()})
    by_class.append(entry)
write('classes.csv', by_class)

quiz = [r for r in history if r['mode'] == 'quiz']
triage = []
gates = ['validated-non-baybayin', 'structure-retry']
for r in quiz:
    if r['gate'] not in gates:
        continue
    entry = {k: r[k] for k in ('key', 'timestamp', 'activity', 'question', 'target', 'gate',
                               'guide', 'hint_time')}
    entry['later_pass'] = min((s['timestamp'] for s in quiz if s['gate'] == 'accepted'
                               and s['key'].split('.')[0] == r['key'].split('.')[0]
                               and s['question'] == r['question'] and s['timestamp'] > r['timestamp']),
                              default='')
    entry['cause'] = 'unavailable'
    triage.append(entry)
assert Counter(r['gate'] for r in triage) == dict.fromkeys(gates, 17)
write('quiz-triage.csv', triage)
raster = read(folder / 'raster-probe.csv')
assert len(raster) == 177
summary = {
    'profiles': ['F', 'F-review-1'],
    'phone_classes': len({r['target'] for r in phone}),
    'paired_acceptances': {k: paired(v) for k, v in groups.items()},
    'phone_reasons': {k: Counter(r[k] for r in phone) for k in ['before_reason', 'outcome']},
    'phone_changes': ['P'+r['id'] for r in phone if r['before'] != r['accepted']],
    'all_controls': paired(controls),
    'by_kind': {k: paired([r for r in controls if r['kind'] == k])
                for k in sorted({r['kind'] for r in controls})},
    'raster_acceptances': {k: sum(r[k] == 'accepted' for r in raster)
                           for k in ['frozen', 'crop125', 'dilation']},
    'quiz_events': {g: {k: Counter(r[k] for r in triage if r['gate'] == g)
                        for k in ('guide', 'target')} for g in gates},
    'quiz_events_followed_by_pass': sum(bool(r['later_pass']) for r in triage),
}
(folder / 'summary.json').write_text(json.dumps(summary, indent=2)+'\n', encoding='utf-8')
print(summary['paired_acceptances'], summary['quiz_events_followed_by_pass'])

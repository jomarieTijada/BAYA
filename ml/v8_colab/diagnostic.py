"""Host-only mechanism check. No V8 weight fitting or test inference.
Run with BAYA_V8_INPUT and BAYA_V8_OUTPUT pointing to private inputs and a writable directory.
"""
from .base import *
exec(env)
exec(host_config)
exec(render)
exec(geometry)
exec(augment)
exec(arch)
exec(forward)
for fragment in ['audit','split','features','profiles','learn','pipeline','metrics','experiments']:
    exec(compile(part(fragment),fragment,'exec'))
rows,sources,sessions=read_sources()
near_count=nearby(rows)
bind_reviews(rows)
split_plan=partition(rows)
dev=[r for r in rows if r['split']!='test']
audit_modifiers(dev)
train=[dict(r) for r in dev if r['split']=='train']
val=[r for r in dev if r['split']=='validation']
assert all(snapshot['baseline_split'][r['digest']]=='validation' for r in val if r['cohort']=='primary')
SMOKE=False
baseline=old_bank()
cases=controls(val,False)
print('A on paired validation cases')
record={'original':evaluate_a(cases,baseline,'original')}
print(record['original']['real'])
print('Fit full training profiles')
stats,marks,refs=training_profiles(train)
neg=weak_supervision(train,stats,baseline)
print('Training candidate labels',Counter(r['certainty'] for r in neg))
pd.DataFrame([{k:r.get(k) for k in ['id','v','weight','certainty','prior_pass','hard']} for r in neg]).to_csv(PRIVATE/'weak.csv',index=False)
model=baseline[0].to(DEVICE)
bank=reference_bank(model,refs)
values=measure(model,cases,bank,stats,marks,{})
for name,rule in [('refit_references',policy('C')),('mark_gate',policy('D')),('shape_gate',policy('E')),('local_gate',policy('F',weights=LOCAL))]:
    record[name]=summary_for(cases,values,rule,prior('confidence_calibration')['temperature'],name)
    print(name,record[name]['real'])
dump(REPORT/'diagnostic.json',record)
dump(REPORT/'similarity.json',evidence_report(cases,values))
print('Done. Fixed V7A weights. Validation intent only.')

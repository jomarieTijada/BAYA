# TODO(verify against original V8 sections 17-22)
def verify_manifest(folder,frozen,lite):
    def read(name):return json.loads((folder/(name+'.json')).read_bytes())
    contract=read('model_contract')
    assert contract['classes']==read('labels')['classes']==LABELS
    assert [o['name'] for o in contract['outputs']]==['logits','embedding','validity']
    assert read('preprocessing')==cfg and read('similarity_policy')==frozen['rule']
    assert read('confidence_calibration')==frozen['temperature']
    assert read('frozen_candidate')==json.loads(json.dumps(frozen))
    assert read('structural_feature_config')['implementation_sha256']==filehash(folder/'reference_runtime.py')
    assert filehash(folder/'best_model.pt')==frozen['model_hash']
    assert filehash(folder/'reference_embeddings.json')==frozen['bank_hash']
    assert (folder/'model.tflite').is_file()==(lite is not None)
    assert len(list((folder/'reference_templates').rglob('*.png')))==236
    for name in ('structural_profiles','curvature_profiles','modifier_profiles','reference_embeddings'):
        assert set(read(name))==set(KNOWN)
    target=folder/'SHA256SUMS'
    hashes={p.relative_to(folder).as_posix():filehash(p) for p in sorted(folder.rglob('*')) if p.is_file() and p!=target}
    target.write_text(''.join(f'{value}  {name}\n' for name,value in hashes.items()),encoding='utf8')
    for line in target.read_text('utf8').splitlines():
        value,name=line.split('  ',1)
        if filehash(folder/name)!=value:raise ValueError('Checksum changed for '+name)
    return len(hashes)

write_contract(frozen,stats,marks)
verified=verify_export(model,ort,lite,indices,val_controls,bank,stats,marks,frozen)
verified['model_files_checked']=verify_manifest(MODEL,frozen,lite)
dump(REPORT/'tflite_conversion_check.json',verified)
print('Model file checks passed',verified['model_files_checked'])

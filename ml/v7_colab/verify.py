"""Check the latest paired smoke artifacts against the unexecuted deliverables."""
import ast,json,hashlib,zipfile
from pathlib import Path
import nbformat
from ml.review.screen import display_name
root=Path('tmp/v7-colab')
def verify():
    model_files="""best_model.pt final_model.pt model.onnx model.tflite labels.json preprocessing.json
    similarity_policy.json reference_embeddings.json structural_profiles.json curvature_profiles.json
    structural_feature_config.json model_contract.json tflite_conversion_check.json RELEASE_STATUS.json
    SHA256SUMS.json README.md"""
    reports="""training_history.csv ocr_metrics.json per_class_metrics.csv method_comparison.csv
    subtype_comparison.csv robustness_results.csv curvature_analysis.csv calibration_results.csv
    confusion_matrix.png normalized_confusion_matrix.png training_curves.png dataset_summary.json
    run_config.json limitations.md model_comparison.csv model_comparison.json model_comparison.png
    architecture_comparison.md comparison_input.json"""
    for v in 'AB':
        name='BAYA_V7'+v
        src=nbformat.read(next(Path('ml/notebooks').glob(name+'_*.ipynb')),4)
        nbformat.validate(src)
        run=nbformat.read(root/(v+'-local.ipynb'),4)
        assert [c.source for c in src.cells]==[c.source for c in run.cells]
        assert len([c for c in src.cells if c.cell_type=='markdown'])==36
        for c,e in zip(src.cells,run.cells):
            if c.cell_type!='code':continue
            ast.parse(c.source)
            assert not c.outputs and c.execution_count is None and e.execution_count
            assert not any(o.output_type=='error' for o in e.outputs)
            assert 'C:\\BAYA' not in c.source and 'from ml.' not in c.source
        path=max((root/'runs').glob('*/'+name+'*.zip'),key=lambda p:p.stat().st_mtime)
        private=path.parent/'private'
        assert len(list((private/'geometry').glob('*.png')))==59
        assert (private/'latest.pt').stat().st_size>100_000_000
        assert (private/'paired_changes.csv').is_file()
        if v=='B':
            assert all((private/'figures'/(k+'.png')).exists() for k in ('cbam_attention','pyramid_features','multiscale_chamfer'))
        with zipfile.ZipFile(path) as z:
            prefix=z.namelist()[0].split('/')[0]+'/'
            files={n.removeprefix(prefix) for n in z.namelist()}
            read=lambda n:json.loads(z.read(prefix+n))
            required={'model/'+f for f in model_files.split()}|{'reports/'+f for f in reports.split()}
            assert not required-files,required-files
            hashes=read('model/SHA256SUMS.json')
            assert set(hashes)==files-{'model/SHA256SUMS.json'}
            for n,h in hashes.items():
                assert n.startswith(('model/','reports/')) and 'private' not in n and 'individual' not in n
                assert hashlib.sha256(z.read(prefix+n)).hexdigest()==h,n
            labels=read('model/labels.json')
            assert len(labels['classes'])==60 and labels['display']==[display_name(t) for t in labels['classes'][:-1]]+['No Class']
            for n in ('structural_profiles','curvature_profiles','reference_embeddings'):
                assert set(read('model/'+n+'.json'))==set(labels['classes'][:-1])
            assert len([n for n in files if n.startswith('model/reference_templates/')])==236
            check=read('model/tflite_conversion_check.json')
            assert check['known_classes']==59 and check['verified'] and not check['decision_disagreements']
            assert read('model/RELEASE_STATUS.json')['deployment_allowed'] is False
            comparison=read('reports/model_comparison.json')
            assert comparison['protocol']['smoke'] and 'Smoke' in comparison['recommendation']
            assert {x['name'] for x in comparison['experiments']}==({'V7A','V6 spatial'}|({'V7B'} if v=='B' else set()))
            print(path,len(files),'files, probes',check['n'],'accepted',check['accepted'],'max error',
                  max(max(d.values()) for d in check['max_absolute_errors'].values()))
if __name__=='__main__':verify()

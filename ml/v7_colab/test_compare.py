"""Artificial counts exercise comparison rules only."""
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from ml.v7_colab.compare import compare_runs


def example(name):
    def experiment(label):
        score = 9 if label == 'V7B' else 8
        return dict(name=label,parameters=42,model_bytes=168,peak_memory_bytes=None,
                    latency_median_ms=.5,latency_p95_ms=.8,seconds=None,
                    cohorts=[dict(split='validation',kind=k,n=10,top1=None if i else score/10,
                                  macro_f1=None,accepted=n,acceptance=n/10)
                             for i,(k,n) in enumerate([('provisional',score),('structural',score-7)])])
    return dict(protocol=dict(split_sha256='a'*64,seed=42),evaluation_sha256='b'*64,
                reference_sha256='c'*64,experiments=[experiment(name),experiment('V6 spatial')])


class ComparisonTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)
        self.other = self.path/'other.json'

    def test_zip_and_tradeoff(self):
        peer = example('V7B')
        peer['experiments'][1]['latency_median_ms'] = .6
        path = self.path/'candidate.zip'
        with zipfile.ZipFile(path,'w') as z:
            z.writestr('Candidate/reports/comparison_input.json', json.dumps(peer))
        result = compare_runs(example('V7A'), path, self.path)
        self.assertEqual(len(result['experiments']),3)
        self.assertIn('trade-off', (self.path/'architecture_comparison.md').read_text('utf8').lower())
        for suffix in ('csv','json','png'):
            self.assertGreater((self.path/f'model_comparison.{suffix}').stat().st_size,100)

    def test_solo_and_json(self):
        compare_runs(example('V7A'), '', self.path)
        self.assertEqual(json.loads((self.path/'comparison_input.json').read_bytes()),example('V7A'))
        peer = example('V7B')
        peer['experiments'][0]['cohorts'][1].update(accepted=0,acceptance=0.)
        self.other.write_text(json.dumps(peer))
        result = compare_runs(example('V7A'),self.other,self.path)
        self.assertIn('V7B', result['recommendation'])
        self.assertIn('development',result['recommendation'])

    def test_smoke_exercises_without_ranking(self):
        own,peer = example('V7A'),example('V7B')
        for report in own,peer:
            p = report['protocol']
            p.update(smoke=True,partition=p.pop('split_sha256'))
            for experiment in report['experiments']:
                experiment['cohorts'][1]['kind']='synthetic_unrelated'
        self.other.write_text(json.dumps(peer))
        result = compare_runs(own,self.other,self.path)
        self.assertIn('Smoke',result['recommendation'])
        self.assertNotIn('V7',result['recommendation'])
        self.assertTrue(any('synthetic unrelated rejection' in s for s in result['validation_changes']))

    def test_mismatches(self):
        for field in ['split_sha256','seed','reference_sha256','evaluation_sha256','n','baseline']:
            peer = example('V7B')
            if field in peer['protocol']:
                peer['protocol'][field] = 'e'*64
            elif field=='n':
                peer['experiments'][0]['cohorts'][0].update(n=20,accepted=18)
            elif field=='baseline':
                peer['experiments'][1]['cohorts'][0]['top1'] = .1
            else:
                peer[field] = 'f'*64
            self.other.write_text(json.dumps(peer))
            with self.subTest(field=field), self.assertRaises(ValueError):
                compare_runs(example('V7A'),self.other,self.path)
            self.assertFalse((self.path/'model_comparison.json').exists())

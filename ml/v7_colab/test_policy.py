"""Contract checks for gate composition, proxy metrics and publication safeguards."""
import unittest
from ml.v7_colab.scoring import assess
from ml.v7_colab import metrics

class PolicyTests(unittest.TestCase):
    def test_coherent_gates(self):
        rule=dict(weights={'snn':.5,'ssim':.5},validity=.85,threshold=.75)
        case=dict(usable=True,pred=4,y=4,confidence=.80,validity=.85,
                  scores=[dict(snn=1.,ssim=.4),dict(snn=.4,ssim=1.)])
        self.assertFalse(assess(case,rule))
        case['scores'].append(dict(snn=.75,ssim=.75))
        self.assertTrue(assess(case,rule))
        for delta in [dict(confidence=.79999999),dict(usable=False),dict(pred=59),dict(y=5),dict(validity=.8499)]:
            self.assertFalse(assess({**case,**delta},rule))

    def test_validation_goals_require_both_reviewed_cohorts(self):
        reviewed=[dict(split='validation',kind=k,n=100,accepted=n,acceptance=n/100)
                  for k,n in [('reviewed_valid',95),('reviewed_invalid',5)]]
        self.assertIn('Unavailable',metrics.objectives(reviewed[:1]))
        self.assertIn('met',metrics.objectives(reviewed))
        reviewed[1].update(accepted=11,acceptance=.11)
        self.assertIn('missed',metrics.objectives(reviewed))
        reviewed[1].update(split='diagnostic')
        self.assertIn('Unavailable',metrics.objectives(reviewed))

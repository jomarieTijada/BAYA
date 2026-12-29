import unittest
from analysis import gates, changes, family, checked, risk

class PolicyTests(unittest.TestCase):
    def test_negative_rates_are_conditional_and_empty_denominators_remain_missing(self):
        self.assertEqual(risk(1,10,2),dict(defect_rate=.1,conditional_rate=.5))
        self.assertEqual(risk(0,0,0),dict(defect_rate=None,conditional_rate=None))
        with self.assertRaises(ValueError):
            risk(2,10,1)

    def row(self, confidence=.8):
        return dict(target='ba',predicted='ba',confidence=confidence,validity=.85,accepted=False,
                    refs=[dict(snn=.99,foregroundSSIM=.4,fusion=.845,passed=False),
                          dict(snn=.6,foregroundSSIM=.2,fusion=.60,passed=True)])

    def test_gates(self):
        self.assertFalse(any(gates(self.row(.799999)).values()))
        x = self.row()
        self.assertTrue(gates(x)['validity'])
        self.assertFalse(gates(x)['spatial'])
        x['refs'][1]['fusion']=.76
        self.assertTrue(gates(x)['spatial'])
        self.assertFalse(gates(x)['spatial_1'])
        x['predicted']='no_class'
        self.assertFalse(any(gates(x).values()))
        x['accepted']=True
        with self.assertRaises(ValueError):
            checked(x)

    def test_directions(self):
        self.assertEqual(changes([True,False,True],[False,True,False]),(1,2))
        with self.assertRaises(ValueError):
            changes([True],[])

    def test_family(self):
        self.assertEqual([family(x) for x in ['da_ra','ng','e_i','nge_ngi','do_du','no_class']],
                         ['base','virama','vowel','upper','lower','unknown'])

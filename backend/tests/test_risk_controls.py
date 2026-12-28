import unittest
from risk_controls import calculate_volume

class RiskControlsTests(unittest.TestCase):
    def test_sizes_at_or_below_two_percent(self):
        r = calculate_volume(equity=1000,risk_percent=2,loss_per_lot=200,volume_min=.01,volume_max=100,volume_step=.01)
        self.assertTrue(r["approved"]); self.assertEqual(r["volume"],.1); self.assertLessEqual(r["estimated_loss"],20)
    def test_blocks_minimum_volume_over_budget(self):
        r = calculate_volume(equity=100,risk_percent=2,loss_per_lot=500,volume_min=.01,volume_max=10,volume_step=.01)
        self.assertFalse(r["approved"]); self.assertEqual(r["volume"],0)
    def test_rejects_risk_above_two_percent(self):
        with self.assertRaises(ValueError):
            calculate_volume(equity=1000,risk_percent=2.1,loss_per_lot=10,volume_min=.01,volume_max=10,volume_step=.01)
    def test_max_volume_rounds_down(self):
        r = calculate_volume(equity=10000,risk_percent=2,loss_per_lot=10,volume_min=.01,volume_max=.105,volume_step=.01)
        self.assertTrue(r["approved"]); self.assertEqual(r["volume"],.1)
    def test_scientific_notation_step(self):
        r = calculate_volume(equity=1000,risk_percent=2,loss_per_lot=10000,volume_min=.00001,volume_max=1,volume_step=.00001)
        self.assertTrue(r["approved"]); self.assertEqual(r["volume"],.002)
    def test_never_rounds_volume_up(self):
        r = calculate_volume(equity=1000,risk_percent=2,loss_per_lot=333,volume_min=.01,volume_max=10,volume_step=.01)
        self.assertTrue(r["approved"]); self.assertLessEqual(r["estimated_loss"],20)

if __name__ == "__main__": unittest.main()

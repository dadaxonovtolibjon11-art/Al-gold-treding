import unittest

from risk_controls import calculate_volume


class RiskControlsTests(unittest.TestCase):
    def test_sizes_at_or_below_two_percent(self):
        result = calculate_volume(equity=1000, risk_percent=2, loss_per_lot=200,
                                  volume_min=0.01, volume_max=100, volume_step=0.01)
        self.assertTrue(result["approved"])
        self.assertEqual(result["volume"], 0.1)
        self.assertLessEqual(result["estimated_loss"], 20)

    def test_blocks_when_minimum_volume_exceeds_budget(self):
        result = calculate_volume(equity=100, risk_percent=2, loss_per_lot=500,
                                  volume_min=0.01, volume_max=10, volume_step=0.01)
        self.assertFalse(result["approved"])
        self.assertEqual(result["volume"], 0)

    def test_rejects_risk_above_two_percent(self):
        with self.assertRaises(ValueError):
            calculate_volume(equity=1000, risk_percent=2.1, loss_per_lot=10,
                             volume_min=0.01, volume_max=10, volume_step=0.01)

    def test_never_rounds_volume_up_to_step(self):
        result = calculate_volume(equity=1000, risk_percent=2, loss_per_lot=333,
                                  volume_min=0.01, volume_max=10, volume_step=0.01)
        self.assertTrue(result["approved"])
        self.assertLessEqual(result["estimated_loss"], 20)


if __name__ == "__main__":
    unittest.main()

import unittest

import numpy as np
import pandas as pd

from market_analysis import atr, build_features, find_fvg, find_order_blocks, analyze_price_action


def sample_bars(n=260):
    close = 2000 + np.arange(n, dtype=float) * 0.2 + np.sin(np.arange(n) / 4)
    open_ = close - 0.1
    high = np.maximum(open_, close) + 0.3
    low = np.minimum(open_, close) - 0.3
    return pd.DataFrame({"open": open_, "high": high, "low": low, "close": close})


class MarketAnalysisTests(unittest.TestCase):
    def test_features_are_causal_and_finite_at_tail(self):
        bars = sample_bars()
        features = build_features(bars)
        self.assertIn("ema50_distance_atr", features.columns)
        self.assertTrue(np.isfinite(features["atr14"].iloc[-1]))
        changed = bars.copy()
        changed.loc[len(changed) - 1, ["close", "high"]] += 100
        earlier = build_features(changed).iloc[:-1]
        original = build_features(bars).iloc[:-1]
        pd.testing.assert_frame_equal(earlier, original)

    def test_fvg_detects_bullish_gap(self):
        bars = sample_bars(40)
        bars.loc[10, ["open", "close", "high", "low"]] = [99.5, 99.5, 100.0, 99.0]
        bars.loc[12, ["open", "close", "high", "low"]] = [101.5, 101.5, 102.0, 101.0]
        gaps = find_fvg(bars)
        self.assertTrue(any(g["type"] == "bullish" and g["lower"] == 100.0
                            and g["upper"] == 101.0 for g in gaps))

    def test_invalid_ohlc_is_rejected(self):
        bars = sample_bars()
        bars.loc[5, "high"] = bars.loc[5, "low"] - 1
        with self.assertRaises(ValueError):
            atr(bars)

    def test_analysis_never_enables_execution(self):
        result = analyze_price_action(sample_bars())
        self.assertFalse(result["execution_enabled"])


if __name__ == "__main__":
    unittest.main()

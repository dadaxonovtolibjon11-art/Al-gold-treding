from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[2]
SOURCE = (ROOT / "mt5" / "AL_GOLD_DEMO_Executor.mq5").read_text(encoding="utf-8")


class ExecutorSourceIntegrityTests(unittest.TestCase):
    def test_no_literal_backslash_newline_sequences_in_executable_source(self):
        self.assertNotIn(r"\\n   if(", SOURCE)
        self.assertNotIn(r"\\n   {", SOURCE)
        self.assertNotIn(r"\\n      ", SOURCE)

    def test_fail_closed_defaults_are_preserved(self):
        self.assertIn("InpTradingEnabled=false", SOURCE)
        self.assertIn("InpEmergencyStop=true", SOURCE)
        self.assertIn("InpRiskPercent=2.0", SOURCE)
        self.assertIn("ACCOUNT_TRADE_MODE_DEMO", SOURCE)

    def test_news_uncertainty_blocks_entries_by_default(self):
        self.assertIn("InpManualNewsClearConfirmed=false", SOURCE)
        self.assertIn("if(!InpManualNewsClearConfirmed)", SOURCE)


if __name__ == "__main__":
    unittest.main()

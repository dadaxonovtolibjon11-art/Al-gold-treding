from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
SOURCE = (ROOT / "mt5" / "AL_GOLD_DEMO_Executor.mq5").read_text(encoding="utf-8")

class DemoExecutorSafetyTests(unittest.TestCase):
    def test_safe_defaults_and_demo_account_gate(self):
        self.assertIn("InpTradingEnabled=false", SOURCE)
        self.assertIn("InpEmergencyStop=true", SOURCE)
        self.assertIn("InpManualNewsClearConfirmed=false", SOURCE)
        self.assertIn("ACCOUNT_TRADE_MODE_DEMO", SOURCE)
        self.assertIn("InpExpectedLogin<=0", SOURCE)
        self.assertIn("InpExpectedServer", SOURCE)

    def test_risk_limit_and_broker_calculations(self):
        self.assertIn("InpRiskPercent>2.0", SOURCE)
        self.assertIn("InpDailyLossLimitPercent>2.0", SOURCE)
        self.assertIn("OrderCalcProfit", SOURCE)
        self.assertIn("OrderCalcMargin", SOURCE)

    def test_entries_require_manual_news_clear_and_attached_stops(self):
        self.assertIn("!InpManualNewsClearConfirmed", SOURCE)
        self.assertIn("trade.Buy(volume,_Symbol,entry,sl,tp", SOURCE)
        self.assertIn("trade.Sell(volume,_Symbol,entry,sl,tp", SOURCE)

    def test_entries_require_fresh_one_shot_consensus(self):
        self.assertIn("ConsumeConsensusAuthorization(buySignal)", SOURCE)
        self.assertIn("FILE_COMMON", SOURCE)
        self.assertIn('fields[3]!="BUY_BIAS"', SOURCE)
        self.assertIn('fields[3]!="SELL_BIAS"', SOURCE)
        self.assertIn('fields[5]!="PASS"', SOURCE)
        self.assertIn('fields[6]!="CLEAR"', SOURCE)
        self.assertIn("FileDelete(fileName,FILE_COMMON)", SOURCE)
        self.assertIn("now-stamp>InpConsensusMaxAgeSeconds", SOURCE)

    def test_volume_is_rounded_down(self):
        self.assertIn("MathFloor((raw+1e-10)/step)*step", SOURCE)
        self.assertIn("sized<vmin", SOURCE)

if __name__ == "__main__":
    unittest.main()

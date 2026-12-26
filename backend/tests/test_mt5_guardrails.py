import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
EXECUTOR = (ROOT / "mt5" / "AL_GOLD_DEMO_Executor.mq5").read_text(encoding="utf-8")
BRIDGE = (ROOT / "mt5" / "AL_GOLD_AI_Bridge.mq5").read_text(encoding="utf-8")


class MT5GuardrailSourceTests(unittest.TestCase):
    def test_executor_defaults_to_stopped(self):
        self.assertIn("InpTradingEnabled=false", EXECUTOR)
        self.assertIn("InpEmergencyStop=true", EXECUTOR)

    def test_executor_hard_blocks_non_demo_accounts(self):
        self.assertIn("ACCOUNT_TRADE_MODE)!=ACCOUNT_TRADE_MODE_DEMO", EXECUTOR)
        self.assertIn("InpExpectedLogin<=0", EXECUTOR)
        self.assertIn("InpExpectedServer", EXECUTOR)

    def test_executor_has_risk_and_broker_protection(self):
        self.assertIn("InpRiskPercent>2.0", EXECUTOR)
        self.assertIn("OrderCalcProfit", EXECUTOR)
        self.assertIn("OrderCalcMargin", EXECUTOR)
        self.assertIn("DailyLossGuard()", EXECUTOR)
        self.assertIn("trade.Buy", EXECUTOR)
        self.assertIn("trade.Sell", EXECUTOR)
        self.assertIn("sl,tp", EXECUTOR)

    def test_read_only_bridge_has_no_order_execution(self):
        self.assertNotIn("trade.Buy", BRIDGE)
        self.assertNotIn("trade.Sell", BRIDGE)
        self.assertNotIn("OrderSend(", BRIDGE)


if __name__ == "__main__":
    unittest.main()

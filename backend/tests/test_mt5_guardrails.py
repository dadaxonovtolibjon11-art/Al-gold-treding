import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
EXECUTOR = (ROOT / "mt5" / "AL_GOLD_DEMO_Executor.mq5").read_text(encoding="utf-8")
BRIDGE = (ROOT / "mt5" / "AL_GOLD_AI_Bridge.mq5").read_text(encoding="utf-8")
WORKER = (ROOT / "worker.js").read_text(encoding="utf-8")


class MT5GuardrailSourceTests(unittest.TestCase):
    def test_executor_defaults_to_stopped(self):
        self.assertIn("InpTradingEnabled=false", EXECUTOR)
        self.assertIn("InpEmergencyStop=true", EXECUTOR)
        self.assertIn("InpManualNewsClearConfirmed=false", EXECUTOR)

    def test_executor_hard_blocks_non_demo_accounts(self):
        self.assertIn("ACCOUNT_TRADE_MODE)!=ACCOUNT_TRADE_MODE_DEMO", EXECUTOR)
        self.assertIn("InpExpectedLogin<=0", EXECUTOR)
        self.assertIn("InpExpectedServer", EXECUTOR)

    def test_executor_has_risk_and_broker_protection(self):
        self.assertIn("InpRiskPercent>2.0", EXECUTOR)
        self.assertIn("OrderCalcProfit", EXECUTOR)
        self.assertIn("OrderCalcMargin", EXECUTOR)
        self.assertIn("DailyLossGuard()", EXECUTOR)
        self.assertIn("if(!InpManualNewsClearConfirmed)", EXECUTOR)
        self.assertIn("trade.Buy", EXECUTOR)
        self.assertIn("trade.Sell", EXECUTOR)
        self.assertIn("sl,tp", EXECUTOR)

    def test_executor_reserves_cost_buffer_and_uses_requested_quote(self):
        self.assertIn("*0.90", EXECUTOR)
        self.assertIn("trade.Buy(volume,_Symbol,entry,sl,tp", EXECUTOR)
        self.assertIn("trade.Sell(volume,_Symbol,entry,sl,tp", EXECUTOR)

    def test_worker_requires_closed_history_and_blocks_unsafe_consensus(self):
        self.assertIn("market.bars.length<200", WORKER)
        self.assertIn('risk.risk_ok!==true', WORKER)
        self.assertIn('news.news_available!==true', WORKER)
        self.assertIn('bullish>=4', WORKER)
        self.assertIn('bearish>=4', WORKER)
        self.assertIn('resultByModule.has(item.module)', WORKER)
        self.assertIn('allDirectionalPresent', WORKER)
        self.assertIn('directionalModules.every', WORKER)

    def test_public_ai_and_market_endpoints_require_separate_app_token(self):
        self.assertIn("function appAuth(req,env)", WORKER)
        self.assertIn("env.APP_ACCESS_TOKEN", WORKER)
        for route in ["/api/economic-calendar", "/api/ai-status", "/api/ai-test", "/api/mt5-symbols", "/api/mt5-ai-analyze"]:
            marker = 'if(url.pathname==="' + route + '"'
            start = WORKER.find(marker)
            self.assertGreaterEqual(start, 0, route)
            self.assertIn("appAuth(request,env)", WORKER[start:start+350], route)

    def test_executor_daily_loss_limit_is_two_percent(self):
        self.assertIn("InpDailyLossLimitPercent=2.0", EXECUTOR)
        self.assertIn("InpDailyLossLimitPercent>2.0", EXECUTOR)
        self.assertIn("InpDailyLossLimitPercent>2.0 ||", EXECUTOR)
        self.assertNotIn("InpDailyLossLimitPercent>10.0", EXECUTOR)

    def test_worker_rejects_unapproved_browser_origins(self):
        self.assertIn("if(origin&&!ALLOWED_ORIGINS.has(origin))", WORKER)
        self.assertIn("Origin ruxsat etilmagan.", WORKER)
        self.assertIn("if(ALLOWED_ORIGINS.has(origin))headers[\"Access-Control-Allow-Origin\"]", WORKER)

    def test_worker_rate_limits_ai_and_disables_caching(self):
        self.assertIn("async function rateLimit", WORKER)
        self.assertIn('rateLimit(request,env,"analysis",6)', WORKER)
        self.assertIn('"Cache-Control":"no-store"', WORKER)

    def test_read_only_bridge_has_no_order_execution(self):
        self.assertNotIn("trade.Buy", BRIDGE)
        self.assertNotIn("trade.Sell", BRIDGE)
        self.assertNotIn("OrderSend(", BRIDGE)


if __name__ == "__main__":
    unittest.main()

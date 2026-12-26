from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
WORKER = (ROOT / "worker.js").read_text(encoding="utf-8")


class WorkerNewsCalendarIntegrityTests(unittest.TestCase):
    def test_deploy_workflow_provisions_kv_binding_before_deploy(self):
        workflow = (ROOT / ".github" / "workflows" / "deploy-cloudflare.yml").read_text(encoding="utf-8")
        self.assertIn('KV_NAMESPACE_TITLE: "AL_GOLD_MT5_DATA"', workflow)
        self.assertIn('binding = "MT5_DATA"', workflow)
        self.assertIn('Provision or reuse MT5_DATA KV namespace', workflow)
        self.assertIn('Deploy Worker with MT5_DATA binding', workflow)
        self.assertIn('secrets.CLOUDFLARE_API_TOKEN', workflow)

    def test_calendar_provider_is_secret_only(self):
        self.assertIn('env.TRADING_ECONOMICS_API_KEY', WORKER)
        self.assertIn('https://api.tradingeconomics.com/calendar/country/All/', WORKER)
        self.assertNotIn('TRADING_ECONOMICS_API_KEY=', WORKER)
        self.assertIn('env.OpenRouter_ap_key', WORKER)

    def test_calendar_unavailable_fails_closed(self):
        self.assertIn('if(!calendar?.available)', WORKER)
        self.assertIn('calendar request xavfsizlik uchun rad etildi.', WORKER)
        self.assertIn('Calendar rate limit oshib ketdi.', WORKER)
        self.assertIn('newsRiskState.blocked', WORKER)
        self.assertIn('risk.risk_ok=false', WORKER)

    def test_high_impact_usd_news_has_time_veto(self):
        self.assertIn('e.importance>=3', WORKER)
        self.assertIn('15*60*1000', WORKER)
        self.assertIn('e.date_span==="1"', WORKER)
        self.assertIn('estimated_time:e.date_span==="1"', WORKER)
        self.assertIn('GET /api/economic-calendar', (ROOT / "cloudflare" / "README.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()

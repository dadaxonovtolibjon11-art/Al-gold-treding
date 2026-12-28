import tempfile
import unittest
from pathlib import Path

from consensus_authorization import issue_consensus_authorization


def valid_modules():
    return [
        {"module": "Trend AI", "available": True, "direction": "BUY"},
        {"module": "Scalping AI", "available": True, "direction": "BUY"},
        {"module": "Technical AI", "available": True, "direction": "BUY"},
        {"module": "Risk Guard AI", "available": True, "direction": "WAIT", "status": "PASS"},
        {"module": "News AI", "available": True, "direction": "WAIT", "status": "CLEAR"},
    ]


class ConsensusAuthorizationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name)
        self.consensus = {"decision": "BUY_BIAS", "valid_directional_modules": 3}

    def tearDown(self):
        self.temp.cleanup()

    def test_issues_exact_one_shot_contract_only_when_all_gates_pass(self):
        result = issue_consensus_authorization(
            symbol="XAUUSD", timeframe="M15", modules=valid_modules(),
            consensus=self.consensus, common_files_dir=str(self.directory), now=1798500000)
        self.assertTrue(result["issued"])
        self.assertEqual((self.directory / "AL_GOLD_CONSENSUS.txt").read_text(),
                         "1798500000|XAUUSD|PERIOD_M15|BUY_BIAS|3|PASS|CLEAR\n")

    def test_missing_news_clear_blocks_and_removes_old_token(self):
        target = self.directory / "AL_GOLD_CONSENSUS.txt"
        target.write_text("old-token")
        modules = valid_modules()
        modules[-1] = {"module": "News AI", "available": False, "status": "UNAVAILABLE"}
        result = issue_consensus_authorization(
            symbol="XAUUSD", timeframe="M15", modules=modules,
            consensus=self.consensus, common_files_dir=str(self.directory), now=1798500000)
        self.assertFalse(result["issued"])
        self.assertFalse(target.exists())
        self.assertIn("News CLEAR", result["reason"])

    def test_blocks_without_three_directional_modules(self):
        modules = valid_modules()
        modules[2]["available"] = False
        result = issue_consensus_authorization(
            symbol="XAUUSD", timeframe="M15", modules=modules,
            consensus=self.consensus, common_files_dir=str(self.directory), now=1798500000)
        self.assertFalse(result["issued"])
        self.assertFalse((self.directory / "AL_GOLD_CONSENSUS.txt").exists())

    def test_blocks_risk_guard_failure(self):
        modules = valid_modules()
        modules[-2]["status"] = "BLOCK"
        result = issue_consensus_authorization(
            symbol="XAUUSD", timeframe="M15", modules=modules,
            consensus=self.consensus, common_files_dir=str(self.directory), now=1798500000)
        self.assertFalse(result["issued"])
        self.assertIn("Risk Guard", result["reason"])

    def test_blocks_non_directional_consensus(self):
        result = issue_consensus_authorization(
            symbol="XAUUSD", timeframe="M15", modules=valid_modules(),
            consensus={"decision": "NO_CONSENSUS", "valid_directional_modules": 3},
            common_files_dir=str(self.directory), now=1798500000)
        self.assertFalse(result["issued"])


if __name__ == "__main__":
    unittest.main()

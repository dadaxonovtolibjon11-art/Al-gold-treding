import json
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from news_calendar import evaluate_economic_calendar


class FakeResponse:
    status = 200
    def __init__(self, payload):
        self.payload = json.dumps(payload).encode()
    def __enter__(self): return self
    def __exit__(self, *args): return False
    def read(self): return self.payload


class NewsCalendarTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc)

    def test_missing_key_is_unavailable_and_blocked(self):
        result = evaluate_economic_calendar(api_key="", now=self.now)
        self.assertFalse(result["available"])
        self.assertTrue(result["blocked"])
        self.assertEqual(result["status"], "UNAVAILABLE")

    def test_high_impact_usd_event_inside_15_minutes_blocks(self):
        payload = [{"Country": "United States", "Currency": "USD", "Importance": 3,
                    "Date": "2026-12-29T12:10:00", "DateSpan": "0",
                    "Event": "CPI"}]
        with patch("news_calendar.urllib.request.urlopen", return_value=FakeResponse(payload)):
            result = evaluate_economic_calendar(api_key="test-key", now=self.now)
        self.assertTrue(result["available"])
        self.assertTrue(result["blocked"])
        self.assertEqual(result["status"], "BLOCK")

    def test_medium_impact_event_outside_five_minutes_is_clear(self):
        payload = [{"Country": "United States", "Currency": "USD", "Importance": 2,
                    "Date": "2026-12-29T12:10:00Z", "DateSpan": "0",
                    "Event": "Minor data"}]
        with patch("news_calendar.urllib.request.urlopen", return_value=FakeResponse(payload)):
            result = evaluate_economic_calendar(api_key="test-key", now=self.now)
        self.assertTrue(result["available"])
        self.assertFalse(result["blocked"])
        self.assertEqual(result["status"], "CLEAR")

    def test_all_day_high_impact_event_blocks(self):
        payload = [{"Country": "United States", "Currency": "USD", "Importance": 3,
                    "Date": "2026-12-29", "DateSpan": "1", "Event": "Holiday"}]
        with patch("news_calendar.urllib.request.urlopen", return_value=FakeResponse(payload)):
            result = evaluate_economic_calendar(api_key="test-key", now=self.now)
        self.assertTrue(result["blocked"])

    def test_unrelated_country_event_is_ignored(self):
        payload = [{"Country": "Canada", "Currency": "CAD", "Importance": 3,
                    "Date": "2026-12-29T12:01:00Z", "DateSpan": "0", "Event": "Canada data"}]
        with patch("news_calendar.urllib.request.urlopen", return_value=FakeResponse(payload)):
            result = evaluate_economic_calendar(api_key="test-key", now=self.now)
        self.assertFalse(result["blocked"])
        self.assertEqual(result["events"], [])

    def test_provider_failure_is_unavailable_and_blocked(self):
        with patch("news_calendar.urllib.request.urlopen", side_effect=TimeoutError()):
            result = evaluate_economic_calendar(api_key="test-key", now=self.now)
        self.assertFalse(result["available"])
        self.assertTrue(result["blocked"])

    def test_invalid_event_time_fails_closed(self):
        payload = [{"Country": "United States", "Currency": "USD", "Importance": 3,
                    "Date": "not-a-time", "DateSpan": "0", "Event": "Unknown"}]
        with patch("news_calendar.urllib.request.urlopen", return_value=FakeResponse(payload)):
            result = evaluate_economic_calendar(api_key="test-key", now=self.now)
        self.assertFalse(result["available"])
        self.assertTrue(result["blocked"])


if __name__ == "__main__":
    unittest.main()

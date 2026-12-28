"""Fail-closed Trading Economics calendar adapter for XAUUSD news risk."""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any


def _parse_event_time(value: Any) -> datetime | None:
    raw = str(value or "").strip()
    if not raw:
        return None
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except ValueError:
        return None


def _is_usd_event(item: dict[str, Any]) -> bool:
    country = str(item.get("Country", "")).strip().lower()
    currency = str(item.get("Currency", "")).strip().upper()
    return currency == "USD" or country in {"united states", "united states of america", "usa"}


def evaluate_economic_calendar(*, api_key: str | None = None,
                               now: datetime | None = None,
                               opener=None) -> dict[str, Any]:
    """Fetch USD/US events and classify current risk. Missing/invalid data blocks."""
    key = (api_key if api_key is not None else os.getenv("TRADING_ECONOMICS_API_KEY", "")).strip()
    if not key:
        return {"available": False, "status": "UNAVAILABLE", "blocked": True,
                "provider": "Trading Economics", "events": [],
                "reason": "TRADING_ECONOMICS_API_KEY sozlanmagan."}

    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    current = current.astimezone(timezone.utc)
    start = (current - timedelta(days=1)).date().isoformat()
    end = (current + timedelta(days=2)).date().isoformat()
    query = urllib.parse.urlencode({"c": key, "f": "json"})
    url = f"https://api.tradingeconomics.com/calendar/country/All/{start}/{end}?{query}"
    request = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "AL-GOLD-AI/1.0"})
    fetch = opener or urllib.request.urlopen
    try:
        with fetch(request, timeout=8) as response:
            if getattr(response, "status", 200) != 200:
                raise ValueError("Calendar provider returned a non-200 response")
            raw = json.loads(response.read().decode("utf-8"))
        if not isinstance(raw, list):
            raise ValueError("Calendar response is not a list")
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, OSError,
            UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
        return {"available": False, "status": "UNAVAILABLE", "blocked": True,
                "provider": "Trading Economics", "events": [],
                "reason": f"Iqtisodiy kalendar tasdiqlanmadi ({type(exc).__name__})."}

    events = []
    for item in raw:
        if not isinstance(item, dict) or not _is_usd_event(item):
            continue
        try:
            importance = int(item.get("Importance", 0))
        except (TypeError, ValueError):
            importance = 0
        if importance < 2:
            continue
        event_time = _parse_event_time(item.get("Date"))
        date_span = str(item.get("DateSpan", "0")).strip() == "1"
        if event_time is None and not date_span:
            return {"available": False, "status": "UNAVAILABLE", "blocked": True,
                    "provider": "Trading Economics", "events": [],
                    "reason": "USD yangiligi vaqti aniqlanmadi; xavfsizlik uchun kalendar rad etildi."}
        events.append({
            "event": str(item.get("Event") or item.get("Category") or "USD economic event")[:180],
            "country": str(item.get("Country") or "")[:80],
            "currency": str(item.get("Currency") or "USD")[:8],
            "importance": importance,
            "time_utc": event_time.isoformat() if event_time else None,
            "date_span": date_span,
            "forecast": str(item.get("Forecast") or "")[:80],
            "previous": str(item.get("Previous") or "")[:80],
        })

    active = []
    for event in events:
        event_time = datetime.fromisoformat(event["time_utc"]) if event["time_utc"] else None
        if event["date_span"]:
            if event["importance"] >= 3 and event_time and event_time.date() == current.date():
                active.append(event)
            elif event["importance"] >= 3 and event_time is None:
                active.append(event)
            continue
        if event_time is None:
            continue
        window = timedelta(minutes=15 if event["importance"] >= 3 else 5)
        if abs((event_time - current).total_seconds()) <= window.total_seconds():
            active.append(event)

    blocked = bool(active)
    return {
        "available": True,
        "status": "BLOCK" if blocked else "CLEAR",
        "blocked": blocked,
        "provider": "Trading Economics",
        "checked_at_utc": current.isoformat(),
        "window_utc": {"from": start, "to": end},
        "events": events,
        "active_risk_events": active,
        "reason": ("USD yuqori/o‘rta ahamiyatli yangilik oynasi ichida; savdo bloklandi."
                   if blocked else "Tekshirilgan USD kalendarida faol yangilik blokirovkasi yo‘q."),
    }

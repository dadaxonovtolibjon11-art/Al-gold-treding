"""Free-tier AI provider adapters for AL GOLD AI.
Keys are read only from server environment variables; never commit keys.
"""
import json
import os
import urllib.error
import urllib.request

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

ROLES = [
    ("Trend", "Evaluate multi-timeframe trend and EMA structure."),
    ("Scalping", "Evaluate short-term momentum and scalping conditions."),
    ("News", "Assess only the supplied economic-news headlines. If none are supplied, say news data is missing."),
    ("Technical", "Evaluate RSI, MACD, support and resistance from supplied data."),
    ("Price Action", "Evaluate candle structure, breakouts and rejection."),
    ("Volatility", "Evaluate ATR, spread and abnormal volatility."),
    ("Risk", "Look for reasons to avoid a trade; prioritize capital protection."),
]


def _post_json(url, headers, payload, timeout=25):
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers={
        "Content-Type": "application/json", **headers
    }, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def _ask_gemini(prompt):
    key = os.getenv("GEMINI_API_KEY", "")
    if not key:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={key}"
    data = _post_json(url, {}, {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.1, "maxOutputTokens": 350}
    })
    return data["candidates"][0]["content"]["parts"][0]["text"]


def _ask_groq(prompt):
    key = os.getenv("GROQ_API_KEY", "")
    if not key:
        raise RuntimeError("GROQ_API_KEY is not configured")
    data = _post_json("https://api.groq.com/openai/v1/chat/completions",
        {"Authorization": f"Bearer {key}"},
        {"model": GROQ_MODEL, "temperature": 0.1, "max_tokens": 350,
         "messages": [{"role": "system", "content": "You are a cautious market-analysis assistant. Never claim certainty. Do not place orders. Return concise JSON with direction (BUY/SELL/WAIT), confidence (0-100), and reason."},
                      {"role": "user", "content": prompt}]})
    return data["choices"][0]["message"]["content"]


def run_free_ai_modules(market_context):
    """Run seven role-separated opinions across available free-tier providers."""
    results = []
    context = json.dumps(market_context, ensure_ascii=False, default=str)
    instrument = str(market_context.get("symbol") or "tanlangan MT5 instrumenti")
    description = str(market_context.get("description") or "")
    for index, (name, task) in enumerate(ROLES):
        provider = "gemini" if index % 2 == 0 else "groq"
        prompt = (
            f"Role: {name}. Task: {task}\n"
            f"Analyze only the supplied MT5 instrument {instrument} ({description}). Do not assume it is gold or forex. "
            "Do not invent live prices, "
            "news, indicators, or future events. This is analysis only, not a trade instruction. "
            "Return JSON: direction, confidence, reason.\n"
            f"Snapshot: {context}"
        )
        try:
            raw = _ask_gemini(prompt) if provider == "gemini" else _ask_groq(prompt)
            results.append({"module": name, "provider": provider, "available": True,
                            "raw_analysis": raw})
        except (urllib.error.URLError, urllib.error.HTTPError, KeyError, ValueError,
                RuntimeError, TimeoutError) as exc:
            results.append({"module": name, "provider": provider, "available": False,
                            "error": str(exc)[:300]})
    return results

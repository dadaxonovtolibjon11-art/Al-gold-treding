"""AL GOLD AI: seven transparent rule-based analysis modules for live MT5 bars.
Runs on Windows alongside a logged-in MT5 terminal. No order execution.
"""
import os
import threading
from datetime import datetime, timezone
from typing import Any

import MetaTrader5 as mt5
import pandas as pd
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from ai_providers import run_free_ai_modules
from consensus_authorization import issue_consensus_authorization
from news_calendar import evaluate_economic_calendar

load_dotenv()
app = Flask(__name__)
allowed_origin = os.getenv("ALLOWED_ORIGIN", "https://dadaxonovtolibjon11-art.github.io")
CORS(app, resources={r"/api/*": {"origins": [allowed_origin]}})
LOCK = threading.RLock()

TIMEFRAMES = {
    "M1": mt5.TIMEFRAME_M1, "M5": mt5.TIMEFRAME_M5,
    "M15": mt5.TIMEFRAME_M15, "M30": mt5.TIMEFRAME_M30,
    "H1": mt5.TIMEFRAME_H1, "H4": mt5.TIMEFRAME_H4, "D1": mt5.TIMEFRAME_D1,
}
MODULES = ["trend", "scalping", "news", "technical", "price_action", "volatility", "risk_guard"]


def mt5_ready():
    with LOCK:
        if mt5.terminal_info() is not None:
            return True, "connected"
        if mt5.initialize():
            return True, "initialized"
        return False, f"MT5 initialize failed: {mt5.last_error()}"


def get_market(symbol, timeframe, bars):
    if timeframe not in TIMEFRAMES:
        return None, "Unsupported timeframe"
    if not 250 <= bars <= 1500:
        return None, "bars must be between 250 and 1500 so EMA200 has sufficient warm-up history"
    with LOCK:
        ok, error = mt5_ready()
        if not ok:
            return None, error
        if not mt5.symbol_select(symbol, True):
            return None, f"Symbol {symbol} not available in MT5 Market Watch"
        # Start at position 1: exclude the currently-forming candle from analysis.
        rates = mt5.copy_rates_from_pos(symbol, TIMEFRAMES[timeframe], 1, bars)
        if rates is None or len(rates) < 220:
            return None, f"Insufficient closed MT5 bars for EMA200: {mt5.last_error()}"
        df = pd.DataFrame(rates)
        df["time"] = pd.to_datetime(df["time"], unit="s", utc=True)
        return df, None


def ema(series, period):
    return series.ewm(span=period, adjust=False).mean()


def rsi(series, period=14):
    delta = series.diff()
    gain = delta.clip(lower=0).ewm(alpha=1 / period, adjust=False).mean()
    loss = (-delta.clip(upper=0)).ewm(alpha=1 / period, adjust=False).mean()
    rs = gain / loss.replace(0, 1e-12)
    return 100 - (100 / (1 + rs))


def indicators(df):
    close = df["close"]
    fast, slow = ema(close, 12), ema(close, 26)
    macd = fast - slow
    signal = ema(macd, 9)
    return {
        "ema50": float(ema(close, 50).iloc[-1]),
        "ema200": float(ema(close, 200).iloc[-1]),
        "rsi14": float(rsi(close).iloc[-1]),
        "macd": float(macd.iloc[-1]),
        "macd_signal": float(signal.iloc[-1]),
    }


def module_result(name, direction, confidence, reason, available=True):
    return {"module": name, "direction": direction, "confidence": round(max(0, min(100, confidence)), 1),
            "reason": reason, "available": available}


def analyze_modules(df, tick, active, symbol, news_status):
    close = df["close"]
    last = df.iloc[-1]
    ind = indicators(df)
    e9, e21 = ema(close, 9), ema(close, 21)
    # True Range includes gaps against the previous close (unlike high-low alone).
    previous_close = close.shift(1)
    true_range = pd.concat([
        df["high"] - df["low"],
        (df["high"] - previous_close).abs(),
        (df["low"] - previous_close).abs(),
    ], axis=1).max(axis=1)
    atr = true_range.ewm(alpha=1 / 14, adjust=False, min_periods=14).mean()
    atr_now = float(atr.iloc[-1])
    info = mt5.symbol_info(symbol)
    spread_points = None
    if tick is not None and info and info.point:
        spread_points = round((float(tick.ask) - float(tick.bid)) / float(info.point), 1)

    modules = []
    if "trend" in active:
        ema50_series = ema(close, 50)
        slope = float(ema50_series.iloc[-1] - ema50_series.iloc[-6])
        bull = ind["ema50"] > ind["ema200"] and slope > 0
        bear = ind["ema50"] < ind["ema200"] and slope < 0
        modules.append(module_result("Trend AI", "BUY" if bull else "SELL" if bear else "WAIT",
            72 if bull or bear else 45, f"EMA50={ind['ema50']:.3f}; EMA200={ind['ema200']:.3f}; slope={slope:.3f}"))

    if "scalping" in active:
        rv = float(rsi(close).iloc[-1])
        bull = e9.iloc[-1] > e21.iloc[-1] and 45 <= rv <= 68
        bear = e9.iloc[-1] < e21.iloc[-1] and 32 <= rv <= 55
        modules.append(module_result("Scalping AI", "BUY" if bull else "SELL" if bear else "WAIT",
            66 if bull or bear else 40, f"EMA9/21; RSI14={rv:.1f}"))

    # News is a mandatory safety module even if the caller hides optional modules.
    news_available = bool(news_status.get("available"))
    news_state = str(news_status.get("status", "UNAVAILABLE"))
    modules.append(module_result("News AI", "WAIT", 0,
        str(news_status.get("reason", "Iqtisodiy kalendar tasdiqlanmadi.")),
        available=news_available))
    modules[-1]["status"] = news_state

    if "technical" in active:
        rv = ind["rsi14"]
        bull = ind["macd"] > ind["macd_signal"] and 50 <= rv < 70
        bear = ind["macd"] < ind["macd_signal"] and 30 < rv <= 50
        modules.append(module_result("Technical AI", "BUY" if bull else "SELL" if bear else "WAIT",
            68 if bull or bear else 42,
            f"MACD={ind['macd']:.4f}; signal={ind['macd_signal']:.4f}; RSI={rv:.1f}"))

    if "price_action" in active:
        prior = df.iloc[-21:-1]
        bull = float(last["close"]) > float(prior["high"].max())
        bear = float(last["close"]) < float(prior["low"].min())
        modules.append(module_result("Price Action AI", "BUY" if bull else "SELL" if bear else "WAIT",
            74 if bull or bear else 38, "Yopilgan sham oldingi 20 sham diapazoni bilan solishtirildi."))

    if "volatility" in active:
        atr_base = float(atr.iloc[-20:].mean())
        ratio = atr_now / atr_base if atr_base else 1.0
        body = float(last["close"] - last["open"])
        direction = "BUY" if ratio > 1.15 and body > 0 else "SELL" if ratio > 1.15 and body < 0 else "WAIT"
        modules.append(module_result("Volatility AI", direction, 60 if direction != "WAIT" else 35,
            f"ATR ratio={ratio:.2f}; candle body={body:.3f}"))

    # Risk Guard is a mandatory safety layer: it cannot be disabled with the optional modules.
    max_spread = float(os.getenv("MAX_SPREAD_POINTS", "120"))
    tick_valid = (tick is not None and float(tick.bid) > 0 and float(tick.ask) >= float(tick.bid)
                  and int(getattr(tick, "time", 0) or 0) > 0
                  and 0 <= (datetime.now(timezone.utc).timestamp() - int(tick.time)) <= 180)
    safe = (tick_valid and spread_points is not None and spread_points >= 0
            and spread_points <= max_spread and atr_now > 0)
    modules.append(module_result("Risk Guard AI", "WAIT", 100 if safe else 0,
        f"Spread={spread_points if spread_points is not None else 'unknown'} points; limit={max_spread}; tick_valid={tick_valid}. " +
        ("Risk tekshiruvi o‘tdi (bu order ruxsati emas)." if safe else "Risk tekshiruvi o‘tmadi yoki tick yo‘q."),
        available=safe))
    modules[-1]["status"] = "PASS" if safe else "BLOCK"

    votes = [m for m in modules if m["available"] and m["module"] != "Risk Guard AI"
             and m["direction"] in ("BUY", "SELL")]
    buy = sum(m["confidence"] for m in votes if m["direction"] == "BUY")
    sell = sum(m["confidence"] for m in votes if m["direction"] == "SELL")
    guard = next((m for m in modules if m["module"] == "Risk Guard AI"), None)
    news_gate = next((m for m in modules if m["module"] == "News AI"), None)
    if guard and not guard["available"]:
        decision = "BLOCKED"
    elif not news_gate or not news_gate["available"] or news_gate.get("status") != "CLEAR":
        decision = "BLOCKED"
    elif len(votes) < 3:
        decision = "INSUFFICIENT_DATA"
    elif buy >= sell * 1.35 and buy > 0:
        decision = "BUY_BIAS"
    elif sell >= buy * 1.35 and sell > 0:
        decision = "SELL_BIAS"
    else:
        decision = "NO_CONSENSUS"
    return modules, {"decision": decision, "buy_score": round(buy, 1), "sell_score": round(sell, 1),
        "valid_directional_modules": len(votes), "execution_enabled": False}


def require_token():
    expected = os.getenv("AL_GOLD_API_TOKEN", "")
    if not expected or request.headers.get("Authorization", "") != f"Bearer {expected}":
        return jsonify({"error": "Unauthorized. Configure API token and send Bearer token."}), 401
    return None


@app.get("/api/health")
def health():
    denied = require_token()
    if denied:
        return denied
    ok, detail = mt5_ready()
    return jsonify({"service": "AL GOLD AI MT5 bridge", "mt5_connected": ok, "detail": detail,
        "server_time_utc": datetime.now(timezone.utc).isoformat(), "execution_enabled": False}), (200 if ok else 503)


@app.get("/api/market")
def market():
    denied = require_token()
    if denied:
        return denied
    symbol = request.args.get("symbol", os.getenv("MT5_SYMBOL", "XAUUSD"))
    timeframe = request.args.get("timeframe", os.getenv("MT5_TIMEFRAME", "M15")).upper()
    try:
        bars = int(request.args.get("bars", os.getenv("MT5_BARS", "300")))
    except (TypeError, ValueError):
        return jsonify({"error": "bars must be an integer between 250 and 1500"}), 400
    df, error = get_market(symbol, timeframe, bars)
    if error:
        return jsonify({"error": error}), 400 if "bars must" in error or "Unsupported timeframe" in error else 503
    tick = mt5.symbol_info_tick(symbol)
    info = mt5.symbol_info(symbol)
    return jsonify({"symbol": symbol, "timeframe": timeframe, "source": "MT5 terminal feed",
        "last_bar_utc": df.iloc[-1]["time"].isoformat(),
        "bid": float(tick.bid) if tick else None, "ask": float(tick.ask) if tick else None,
        "spread_points": round((tick.ask - tick.bid) / info.point, 1) if tick and info and info.point else None,
        "indicators": indicators(df),
        "bars": [{"time": r.time.isoformat(), "open": float(r.open), "high": float(r.high),
                  "low": float(r.low), "close": float(r.close), "tick_volume": int(r.tick_volume)}
                 for r in df.tail(250).itertuples()})


@app.post("/api/ai-analyze")
def ai_analyze():
    denied = require_token()
    if denied:
        return denied
    payload = request.get_json(silent=True) or {}
    # The caller supplies a snapshot from the authenticated MT5 bridge.
    # AI providers never receive account credentials or order permissions.
    results = run_free_ai_modules(payload)
    available = [item for item in results if item.get("available")]
    return jsonify({
        "providers_configured": {
            "gemini": bool(os.getenv("GEMINI_API_KEY")),
            "groq": bool(os.getenv("GROQ_API_KEY"))
        },
        "requested_modules": 7,
        "available_modules": len(available),
        "results": results,
        "execution_enabled": False,
        "notice": "AI fikrlari mustaqil tahlil; ular order bermaydi va kafolatlangan signal emas."
    })


@app.get("/api/analyze")
def analyze():
    denied = require_token()
    if denied:
        return denied
    symbol = request.args.get("symbol", os.getenv("MT5_SYMBOL", "XAUUSD"))
    timeframe = request.args.get("timeframe", os.getenv("MT5_TIMEFRAME", "M15")).upper()
    active = [x.strip() for x in request.args.get("modules", ",".join(MODULES)).split(",") if x.strip() in MODULES]
    df, error = get_market(symbol, timeframe, 300)
    if error:
        return jsonify({"error": error}), 503
    tick = mt5.symbol_info_tick(symbol)
    news_status = evaluate_economic_calendar()
    modules, consensus = analyze_modules(df, tick, active, symbol, news_status)
    authorization = issue_consensus_authorization(
        symbol=symbol, timeframe=timeframe, modules=modules, consensus=consensus)
    return jsonify({"symbol": symbol, "timeframe": timeframe, "source": "MT5 terminal feed",
        "last_bar_utc": df.iloc[-1]["time"].isoformat(), "modules": modules, "consensus": consensus,
        "demo_authorization": authorization,
        "economic_calendar": news_status,
        "execution_enabled": False,
        "notice": "Tahlil order emas. DEMO ruxsati faqat barcha xavfsizlik darvozalari o'tsa beriladi; real order ijrosi bloklangan."})


if __name__ == "__main__":
    # Local-only. Expose remotely only behind HTTPS, authentication and a firewall.
    app.run(host="127.0.0.1", port=8787, debug=False)

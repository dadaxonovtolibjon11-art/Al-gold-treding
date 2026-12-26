"""Deterministic XAUUSD market features and price-action structures.

This module is analysis-only. It never emits broker orders or position sizes.
Rows must be chronological OHLC data; the last row may be a forming candle,
so callers should pass completed candles when producing actionable analysis.
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

_REQUIRED = {"open", "high", "low", "close"}


def _validate_bars(bars: pd.DataFrame) -> pd.DataFrame:
    if not isinstance(bars, pd.DataFrame) or not _REQUIRED.issubset(bars.columns):
        raise ValueError("OHLC DataFrame with open/high/low/close is required")
    if len(bars) < 30:
        raise ValueError("At least 30 candles are required")
    frame = bars.copy()
    for column in _REQUIRED:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    values = frame[list(_REQUIRED)].to_numpy(dtype=float)
    if not np.isfinite(values).all():
        raise ValueError("OHLC contains missing or non-finite values")
    if (frame["high"] < frame[["open", "close", "low"]].max(axis=1)).any():
        raise ValueError("Invalid OHLC: high is below another candle price")
    if (frame["low"] > frame[["open", "close", "high"]].min(axis=1)).any():
        raise ValueError("Invalid OHLC: low is above another candle price")
    return frame.reset_index(drop=True)


def atr(bars: pd.DataFrame, period: int = 14) -> pd.Series:
    frame = _validate_bars(bars)
    if period < 2:
        raise ValueError("ATR period must be at least 2")
    previous_close = frame["close"].shift(1)
    true_range = pd.concat([
        frame["high"] - frame["low"],
        (frame["high"] - previous_close).abs(),
        (frame["low"] - previous_close).abs(),
    ], axis=1).max(axis=1)
    return true_range.ewm(alpha=1 / period, adjust=False, min_periods=period).mean()


def build_features(bars: pd.DataFrame) -> pd.DataFrame:
    """Build compact, causal features; no future candle is used."""
    frame = _validate_bars(bars)
    close = frame["close"]
    result = pd.DataFrame(index=frame.index)
    for period in (9, 20, 50, 200):
        ema = close.ewm(span=period, adjust=False, min_periods=period).mean()
        result[f"ema{period}_distance_atr"] = (close - ema) / atr(frame).replace(0, np.nan)
    delta = close.diff()
    gain = delta.clip(lower=0).ewm(alpha=1 / 14, adjust=False, min_periods=14).mean()
    loss = (-delta.clip(upper=0)).ewm(alpha=1 / 14, adjust=False, min_periods=14).mean()
    rs = gain / loss.replace(0, np.nan)
    result["rsi14"] = 100 - 100 / (1 + rs)
    result["atr14"] = atr(frame)
    result["return_1"] = close.pct_change()
    result["return_5"] = close.pct_change(5)
    result["range_atr"] = (frame["high"] - frame["low"]) / result["atr14"].replace(0, np.nan)
    result["body_atr"] = (frame["close"] - frame["open"]) / result["atr14"].replace(0, np.nan)
    return result.replace([np.inf, -np.inf], np.nan)


def find_fvg(bars: pd.DataFrame, lookback: int = 80) -> list[dict[str, Any]]:
    """Return three-candle fair-value gaps, newest first; no gap is predicted."""
    frame = _validate_bars(bars).tail(max(3, min(int(lookback), len(bars)))).reset_index(drop=True)
    gaps: list[dict[str, Any]] = []
    for i in range(2, len(frame)):
        left, right = frame.iloc[i - 2], frame.iloc[i]
        if float(left["high"]) < float(right["low"]):
            gaps.append({"type": "bullish", "lower": float(left["high"]),
                         "upper": float(right["low"]), "candle_index": i})
        elif float(left["low"]) > float(right["high"]):
            gaps.append({"type": "bearish", "lower": float(right["high"]),
                         "upper": float(left["low"]), "candle_index": i})
    return list(reversed(gaps))


def find_order_blocks(bars: pd.DataFrame, lookback: int = 80,
                      impulse_atr: float = 1.5) -> list[dict[str, Any]]:
    """Simple auditable OB candidates: last opposite candle before an ATR impulse
    that closes beyond the prior 10-candle range. Candidates are not trade signals.
    """
    frame = _validate_bars(bars)
    vol = atr(frame)
    start = max(11, len(frame) - max(12, min(int(lookback), len(frame))))
    blocks: list[dict[str, Any]] = []
    for i in range(start + 1, len(frame)):
        current = frame.iloc[i]
        a = float(vol.iloc[i]) if pd.notna(vol.iloc[i]) else 0.0
        if a <= 0:
            continue
        prior = frame.iloc[i - 10:i]
        body = float(current["close"] - current["open"])
        bullish_break = body >= impulse_atr * a and float(current["close"]) > float(prior["high"].max())
        bearish_break = -body >= impulse_atr * a and float(current["close"]) < float(prior["low"].min())
        if not (bullish_break or bearish_break):
            continue
        side = "bullish" if bullish_break else "bearish"
        for j in range(i - 1, max(start - 1, i - 6), -1):
            candidate = frame.iloc[j]
            opposite = (float(candidate["close"]) < float(candidate["open"])) if bullish_break else (float(candidate["close"]) > float(candidate["open"]))
            if opposite:
                blocks.append({"type": side, "lower": float(candidate["low"]),
                               "upper": float(candidate["high"]), "candle_index": j,
                               "break_candle_index": i})
                break
    return list(reversed(blocks))


def analyze_price_action(bars: pd.DataFrame) -> dict[str, Any]:
    frame = _validate_bars(bars)
    features = build_features(frame)
    latest = features.iloc[-1]
    if pd.isna(latest["atr14"]) or float(latest["atr14"]) <= 0:
        return {"available": False, "direction": "WAIT",
                "reason": "ATR is missing or invalid; analysis blocked."}
    return {
        "available": True,
        "direction": "BUY" if latest["ema50_distance_atr"] > latest["ema200_distance_atr"]
                     and latest["rsi14"] > 50 else
                     "SELL" if latest["ema50_distance_atr"] < latest["ema200_distance_atr"]
                     and latest["rsi14"] < 50 else "WAIT",
        "atr": float(latest["atr14"]),
        "rsi14": float(latest["rsi14"]) if pd.notna(latest["rsi14"]) else None,
        "fvg": find_fvg(frame)[:5],
        "order_blocks": find_order_blocks(frame)[:5],
        "execution_enabled": False,
    }

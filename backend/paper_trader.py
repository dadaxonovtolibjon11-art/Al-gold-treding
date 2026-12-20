"""AL GOLD AI — unattended DEMO paper-trading worker.

This is deliberately a PAPER simulator: it never calls mt5.order_send(),
never places broker orders, and never accesses account funds. It reads closed
market candles from a logged-in MT5 desktop terminal and writes a local SQLite
journal. Run on an always-on Windows VPS beside MT5.
"""
import os
import time
import sqlite3
import logging
from datetime import datetime, timezone, date

import MetaTrader5 as mt5
import pandas as pd
from dotenv import load_dotenv

load_dotenv()
SYMBOL = os.getenv("MT5_SYMBOL", "XAUUSD")
TIMEFRAME_NAME = os.getenv("PAPER_TIMEFRAME", "M5").upper()
POLL_SECONDS = max(10, int(os.getenv("PAPER_POLL_SECONDS", "15")))
DB_PATH = os.getenv("PAPER_DB_PATH", "paper_trades.sqlite3")
STARTING_R = float(os.getenv("PAPER_DAILY_LOSS_LIMIT_R", "2"))
TIMEFRAMES = {"M1": mt5.TIMEFRAME_M1, "M5": mt5.TIMEFRAME_M5,
              "M15": mt5.TIMEFRAME_M15, "M30": mt5.TIMEFRAME_M30}
logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s %(levelname)s %(message)s")

def db():
    con = sqlite3.connect(DB_PATH)
    con.execute("""CREATE TABLE IF NOT EXISTS trades (
      id INTEGER PRIMARY KEY, symbol TEXT, timeframe TEXT, side TEXT,
      opened_utc TEXT, closed_utc TEXT, entry REAL, stop REAL, target REAL,
      exit REAL, result_r REAL, status TEXT, reason TEXT)""")
    con.commit()
    return con

def connect():
    if mt5.terminal_info() is not None:
        return True
    if mt5.initialize():
        return True
    logging.error("MT5 init failed: %s", mt5.last_error())
    return False

def candles():
    if TIMEFRAME_NAME not in TIMEFRAMES:
        raise ValueError("PAPER_TIMEFRAME must be M1, M5, M15 or M30")
    if not mt5.symbol_select(SYMBOL, True):
        raise RuntimeError("Symbol unavailable in MT5 Market Watch: " + SYMBOL)
    # start_pos=1 excludes the still-forming candle.
    rates = mt5.copy_rates_from_pos(SYMBOL, TIMEFRAMES[TIMEFRAME_NAME], 1, 250)
    if rates is None or len(rates) < 60:
        raise RuntimeError("Not enough closed MT5 candles: " + str(mt5.last_error()))
    df = pd.DataFrame(rates).sort_values("time").reset_index(drop=True)
    df["ema9"] = df.close.ewm(span=9, adjust=False).mean()
    df["ema21"] = df.close.ewm(span=21, adjust=False).mean()
    delta = df.close.diff()
    gain = delta.clip(lower=0).ewm(alpha=1/14, adjust=False).mean()
    loss = (-delta.clip(upper=0)).ewm(alpha=1/14, adjust=False).mean()
    df["rsi"] = 100 - 100 / (1 + gain / loss.replace(0, 1e-12))
    tr = pd.concat([df.high-df.low, (df.high-df.close.shift()).abs(),
                    (df.low-df.close.shift()).abs()], axis=1).max(axis=1)
    df["atr"] = tr.rolling(14).mean()
    return df

def current_open(con):
    return con.execute("SELECT id,side,entry,stop,target,opened_utc FROM trades WHERE status='OPEN' ORDER BY id DESC LIMIT 1").fetchone()

def daily_r(con):
    today = datetime.now(timezone.utc).date().isoformat()
    row = con.execute("SELECT COALESCE(SUM(result_r),0) FROM trades WHERE status='CLOSED' AND substr(closed_utc,1,10)=?", (today,)).fetchone()
    return float(row[0])

def manage_open(con, trade, bar):
    tid, side, entry, stop, target, opened = trade
    # Do not evaluate the entry candle: its high/low occurred before the close-entry.
    if int(bar.time) <= int(opened):
        return
    # Conservative tie-break: if SL and TP occur in the same candle, assume SL first.
    if side == "BUY":
        hit_sl, hit_tp = bar.low <= stop, bar.high >= target
    else:
        hit_sl, hit_tp = bar.high >= stop, bar.low <= target
    exit_price = None
    reason = ""
    if hit_sl:
        exit_price, reason = stop, "STOP_LOSS (conservative candle rule)"
    elif hit_tp:
        exit_price, reason = target, "TAKE_PROFIT"
    if exit_price is not None:
        risk = abs(entry - stop)
        signed = (exit_price-entry) if side == "BUY" else (entry-exit_price)
        result_r = signed / risk if risk else 0.0
        con.execute("UPDATE trades SET closed_utc=?,exit=?,result_r=?,status='CLOSED',reason=? WHERE id=?",
                    (datetime.now(timezone.utc).isoformat(), float(exit_price), float(result_r), reason, tid))
        con.commit()
        logging.info("PAPER CLOSED #%s %s %.2fR (%s)", tid, side, result_r, reason)

def maybe_open(con, df):
    bar = df.iloc[-1]
    prev = df.iloc[-2]
    stamp = int(bar.time)
    last = con.execute("SELECT opened_utc FROM trades ORDER BY id DESC LIMIT 1").fetchone()
    if last and last[0] == str(stamp):
        return
    if current_open(con):
        return
    if daily_r(con) <= -STARTING_R:
        logging.warning("Daily paper loss guard reached (<= -%.1fR); entries paused.", STARTING_R)
        return
    atr = float(bar.atr)
    if not atr or pd.isna(atr) or atr <= 0:
        return
    cross_up = prev.ema9 <= prev.ema21 and bar.ema9 > bar.ema21
    cross_down = prev.ema9 >= prev.ema21 and bar.ema9 < bar.ema21
    side = "BUY" if cross_up and 50 <= bar.rsi <= 68 else "SELL" if cross_down and 32 <= bar.rsi <= 50 else None
    if not side:
        logging.info("No entry: closed bar has no qualifying EMA9/21 + RSI setup.")
        return
    entry = float(bar.close)
    distance = 1.5 * atr
    stop = entry-distance if side == "BUY" else entry+distance
    target = entry+2*distance if side == "BUY" else entry-2*distance
    con.execute("""INSERT INTO trades(symbol,timeframe,side,opened_utc,entry,stop,target,status,reason)
                   VALUES(?,?,?,?,?,?,?,'OPEN','EMA9/21 cross + RSI filter; paper only')""",
                (SYMBOL,TIMEFRAME_NAME,side,str(stamp),entry,stop,target))
    con.commit()
    logging.info("PAPER OPEN %s %s entry=%.5f SL=%.5f TP=%.5f", SYMBOL, side, entry, stop, target)

def main():
    logging.warning("PAPER MODE ONLY. No broker orders can be sent by this program.")
    con = db()
    while True:
        try:
            if not connect():
                time.sleep(POLL_SECONDS)
                continue
            df = candles()
            bar = df.iloc[-1]
            trade = current_open(con)
            if trade:
                manage_open(con, trade, bar)
            maybe_open(con, df)
            logging.info("heartbeat symbol=%s tf=%s closed_bar=%s daily_R=%.2f",
                         SYMBOL, TIMEFRAME_NAME, datetime.fromtimestamp(int(bar.time), timezone.utc).isoformat(), daily_r(con))
        except KeyboardInterrupt:
            break
        except Exception:
            logging.exception("Paper worker iteration failed; retrying.")
        time.sleep(POLL_SECONDS)
    mt5.shutdown()
    con.close()

if __name__ == "__main__":
    main()

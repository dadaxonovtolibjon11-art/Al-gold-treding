# AL GOLD AI — MT5 live analysis bridge

This backend reads real bars and ticks from a MetaTrader 5 desktop terminal logged into the user's XM account and runs seven transparent rule-based analysis modules. It does not place trades.

## Important safety and architecture

- Runs on Windows beside the desktop MT5 terminal. The official MetaTrader Python integration communicates with the terminal process.
- GitHub Pages hosts only the website frontend; it cannot run this Python service.
- Never put XM passwords, API tokens, or broker credentials in GitHub, HTML, browser storage, or chat.
- No order execution endpoint exists. A BUY/SELL bias is not a trade instruction.
- News AI returns unavailable until a trusted economic-calendar adapter is configured. It does not invent news.
- Risk Guard is a safety veto/check, not a signal generator.
- The seven modules are transparent technical rule engines, not seven external large language models.

## Install on the Windows MT5 host

1. Install Python 3.11 (64-bit) and the XM MT5 desktop terminal.
2. Log in to the intended DEMO account in MT5 and make sure XAUUSD is visible in Market Watch. XM symbol names may have suffixes; use the exact name shown there.
3. Open this backend folder in Command Prompt and run:

   py -3.11 -m venv .venv

   .venv\Scripts\activate

   pip install -r requirements.txt

4. Copy .env.example to .env. Set a long random AL_GOLD_API_TOKEN, the exact ALLOWED_ORIGIN, and correct MT5_SYMBOL.
5. Start: python engine.py
6. The service binds to localhost port 8787. For remote website access, deploy behind HTTPS with a reverse proxy, firewall, rate limits and secret management. Do not expose port 8787 directly to the public internet.
7. Test GET /api/health, GET /api/market?symbol=XAUUSD&timeframe=M15 and GET /api/analyze?symbol=XAUUSD&timeframe=M15 with header Authorization: Bearer YOUR_TOKEN.

## Seven modules

1. Trend AI — EMA50/EMA200 alignment and EMA50 slope.
2. Scalping AI — EMA9/EMA21 and RSI14.
3. News AI — unavailable until a verified economic calendar adapter is configured.
4. Technical AI — MACD and RSI.
5. Price Action AI — break of previous 20-bar high/low.
6. Volatility AI — ATR expansion and candle body direction.
7. Risk Guard AI — checks MT5 tick spread against configured maximum and can veto analysis.

The consensus is a weighted rule-based directional bias. It is not a prediction guarantee, external LLM ensemble, or live order authorization.

## Timeframes

M1, M5, M15, M30, H1, H4, D1.

## Troubleshooting

- MT5 initialize failed: open desktop terminal, log in, and verify it runs on this same Windows machine.
- Symbol unavailable: check exact gold symbol name in Market Watch.
- Insufficient bars: open the symbol chart and allow history to download.
- 401: verify AL_GOLD_API_TOKEN and Bearer header.
- CORS: set ALLOWED_ORIGIN to exact GitHub Pages origin.

Official reference: https://www.mql5.com/en/docs/python_metatrader5


## Unattended demo paper trading (new)

`paper_trader.py` is a separate, continuously running PAPER simulator. It reads only completed M1/M5/M15/M30 candles from the locally logged-in MT5 terminal, applies an EMA9/EMA21 cross with an RSI filter, uses a 1.5 ATR stop and 2R target, and records simulated outcomes in `paper_trades.sqlite3`. If the daily paper result reaches -2R, it pauses new entries for that UTC day. If stop and target are both touched in one candle, it assumes the stop was hit first.

Start it with `3-START-PAPER-TRADER.bat`. Keep the Windows machine/VPS, MT5 desktop terminal and this process running. To run while the phone is off, this must be installed on an always-on Windows VPS; GitHub Pages and a Cloudflare Worker alone cannot host the MT5 terminal process. Configure Windows Task Scheduler to start MT5 and this launcher at user logon, and verify the demo terminal reconnects after reboot.

**Strict boundary:** this worker never calls `mt5.order_send()`, never places demo or real broker orders, and is not evidence of profitability. It is a paper-trading soak test only. The SQLite results are simulated price-point/R multiples, not broker account P/L. Do not enable real trading from this script.


## Economic calendar safety gate

Set `TRADING_ECONOMICS_API_KEY` as a private environment variable on the Windows host running this backend. Never commit the key or place it in the dashboard. The backend requests the Trading Economics calendar and filters USD / United States events. High-impact events block within 15 minutes; medium-impact events block within 5 minutes; high-impact all-day events block for the UTC day. Missing credentials, timeouts, provider errors, malformed responses, or ambiguous USD event times mark News AI unavailable and block consensus. The calendar is a safety veto, not a price predictor. A successful calendar response is not a guarantee against market volatility.

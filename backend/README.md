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

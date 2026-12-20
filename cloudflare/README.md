# AL GOLD AI — Cloudflare Worker gateway

This Worker is an HTTPS gateway for the GitHub Pages interface. It can call OpenRouter for text analysis, but it does **not** run MetaTrader 5 and does **not** place trades.

## Deploy from a phone

1. Sign in at https://dash.cloudflare.com/
2. Open **Workers & Pages** and select the Worker named `al-gold-ai-gateway` (or create it).
3. Open **Edit code** and replace the code with the complete contents of `worker.js`.
4. Select **Deploy**.
5. Open Worker **Settings → Variables and Secrets** and add:
   - `OPENROUTER_API_KEY` — **Secret**, paste the OpenRouter key here. Never put it in GitHub or the website.
   - `OPENROUTER_MODEL` — optional text variable; default is `openrouter/free`.
6. Save and deploy if Cloudflare asks.

## Test

Open `https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev/api/health`.

Expected: `ai_configured: true` after the secret is saved; `bridge_connected: false` until a separate MT5 bridge is configured; `execution_enabled: false`.

## MT5 bridge

The Worker only forwards market-data GET requests to a separate authenticated HTTPS MT5 bridge. A Windows computer or Windows VPS with the XM MT5 desktop terminal is required for the Python MetaTrader integration. GitHub Pages and a Cloudflare Worker cannot run that terminal.

Do not expose broker passwords, API tokens, or bridge credentials in browser JavaScript, GitHub files, or chat. This Worker has no order endpoint and cannot place demo or real broker trades.

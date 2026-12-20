# AL GOLD AI — Cloudflare Worker gateway

This Worker is a small HTTPS gateway for the GitHub Pages interface. It does **not** run MetaTrader 5 and does **not** place trades.

## Deploy from a phone

1. Sign in at https://dash.cloudflare.com/
2. Open **Workers & Pages** → **Create** → **Create Worker**.
3. Name it `al-gold-ai-gateway`, create/deploy it, then open **Edit code**.
4. Replace the starter code with the complete contents of `worker.js`, then **Deploy**.
5. In Worker **Settings → Variables and Secrets**, add these only when a separate HTTPS MT5 bridge exists:
   - `MT5_BRIDGE_URL` — secret or variable containing the bridge's HTTPS base URL.
   - `MT5_BRIDGE_TOKEN` — **Secret**, the server-to-server bearer token.
6. Do not put either value in GitHub Pages HTML or in a public GitHub file.

## Test

Open `https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev/api/health`.

Expected before an MT5 bridge is configured:
`bridge_connected: false`, `execution_enabled: false`.

`/api/market` and `/api/analyze` return HTTP 503 until a compatible HTTPS bridge is configured. This is intentional; no simulated quote is presented as live XM data.

## Free-plan limits and architecture

The Worker is suitable for lightweight API routing and status checks. It cannot host the Windows MetaTrader 5 terminal or keep the Python MT5 package running. A separately hosted, reachable HTTPS bridge is still required for live XM MT5 quotes. Do not expose a bridge token in browser JavaScript. This gateway only forwards GET requests and contains no order endpoint.

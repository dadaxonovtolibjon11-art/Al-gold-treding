# AL GOLD AI — Cloudflare Worker

This repository deploys the production API from the root `worker.js` file using `.github/workflows/deploy-cloudflare.yml` and `cloudflare/wrangler.toml`.

## Required Worker configuration

In Cloudflare → Workers & Pages → `gold-ai-trading-api` → Settings:

1. Add a Workers KV namespace binding named `MT5_DATA`.
2. Add Secret `MT5_BRIDGE_TOKEN` (use the same private value in the MT5 EA input).
3. Add Secret `OPENROUTER_API_KEY`.
4. Optional text variable: `OPENROUTER_MODEL` (default `openai/gpt-4o-mini`).
5. Redeploy the Worker after changing bindings or secrets.

The GitHub Actions deployment requires repository secret `CLOUDFLARE_API_TOKEN`. Never put API keys, bridge tokens, or broker credentials in source files, GitHub Pages, or chat.

## Health and AI checks

- `GET /health` — Worker health plus KV, token, AI-secret presence and whether a recent MT5 symbol heartbeat was received. Presence does not prove that the AI key is valid.
- `GET /api/ai-status` — reports whether the OpenRouter secret is present.
- `POST /api/ai-test` — makes a small real OpenRouter connectivity test. KV is required so this endpoint can enforce rate limits.
- `GET /api/mt5-symbols` — reads the latest instrument list pushed by the MT5 EA.
- `POST /api/mt5-ai-analyze` — requests closed-candle data from the EA and returns AI analysis only.

## MT5 bridge

The MT5 Expert Advisor is `mt5/AL_GOLD_AI_Bridge.mq5`. It is read-only: it sends symbol metadata and requested closed candles to the Worker. It does not place, modify, or close orders. Run it in desktop MT5 or a Windows VPS; the MT5 Android app cannot run Expert Advisors.

In MT5, add the exact Worker HTTPS origin to Tools → Options → Expert Advisors → Allow WebRequest, then set `InpWorkerURL` and `InpBridgeToken` in the EA inputs.

## Safety status

The current Worker has no broker order endpoint. DEMO/REAL profile selection in the website is not a broker login and does not execute trades. REAL order execution remains disabled. Do not treat an AI analysis as a trade instruction; verify risk and execution separately.

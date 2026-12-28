# Secure DEMO bridge integration — architecture decision

Status: proposed; documentation only. No order-execution path is enabled by this document.

## Current verified boundaries
- Production Cloudflare Worker is worker.js. It receives read-only market data from a desktop MT5 EA and requests closed candles for AI analysis.
- The Worker reports trading_enabled=false and has no broker order endpoint.
- MT5 Android cannot run Expert Advisors. The read-only EA must run in desktop MT5 or a Windows VPS.
- The separate DEMO executor and local consensus producer are not deployed as part of the production Worker. A Cloudflare Worker cannot write directly to a Windows terminal Common Files directory.
- The Worker depends on KV binding MT5_DATA, secret MT5_BRIDGE_TOKEN, and secret OPENROUTER_API_KEY. Missing configuration must fail closed.

## Decision
Keep Cloudflare as an analysis/control-plane service and keep any future order execution entirely on a user-controlled desktop MT5 terminal. Do not make the Worker execute broker orders or access the terminal filesystem.

The integration must use a desktop-side bridge process (or one carefully audited MT5 EA) that:
1. Authenticates to the Worker using a private bridge token stored only in terminal/host configuration.
2. Sends only closed-candle and symbol metadata; rejects malformed, stale, out-of-order, or mismatched data.
3. Requests analysis for a configured symbol/timeframe and receives a structured response.
4. Converts the response into a short-lived, one-use authorization artifact locally, binding symbol, timeframe, direction, timestamp, and unique nonce.
5. Never accepts authorization based only on a client-supplied PASS string. The desktop executor independently verifies freshness, nonce reuse, symbol/timeframe, account mode, and risk limits.
6. Consumes the artifact after one attempt. Restart, timeout, mismatch, missing news status, or any exception means no trade.

## Mandatory execution gates
All gates are required simultaneously; otherwise the executor remains idle:
- DEMO account only, verified from the terminal's actual account trade mode. REAL and contest/unknown modes are blocked.
- Trading disabled by default; explicit local opt-in required for every test session.
- Exact demo login and server allowlist; no wildcard.
- Emergency stop and terminal/account trade permissions checked on every evaluation.
- Maximum risk per trade: 2% of current equity, calculated from broker-side stop-loss loss. Round volume down; reject if minimum lot exceeds budget.
- Daily loss ceiling: 2% of day-start equity. No new entries after breach.
- Stop-loss required; risk/reward at least 1:1; margin check required.
- High-impact USD news, unavailable news provider, stale news data, or ambiguous event classification blocks entries.
- One position per symbol/magic; duplicate signals and reused nonces are rejected.
- No auto-switching from DEMO to REAL under any circumstances.

## Required integration sequence
1. Configure Cloudflare KV and secrets outside source control. Never paste secrets into chat or commit them.
2. Verify Worker health reports KV/token/AI configured. Then run the bounded AI connectivity test.
3. Compile the read-only EA in MetaEditor with zero errors/warnings and verify authenticated symbol heartbeat.
4. Add a dedicated authenticated analysis-result handoff endpoint with bounded payloads, TTL, replay protection, and rate limits. Test unauthorized, malformed, stale, duplicate, and expired requests.
5. Implement desktop-side local handoff. Do not expose the local terminal filesystem to the public internet.
6. Compile the DEMO executor in MetaEditor and run unit/source checks plus a forward test on a disposable XM DEMO account. Verify REAL mode is rejected and every failed gate produces zero orders.
7. Only after independent review and written user approval may a separate decision be made about broader deployment. This document does not authorize REAL trading.

## Acceptance tests before any DEMO execution
- Missing KV/token/AI configuration fails closed.
- Wrong token returns unauthorized and stores no market data.
- A stale or future-dated market snapshot is rejected.
- A response for another symbol/timeframe is rejected.
- Fewer than three distinct directional modules cannot authorize.
- Risk Guard must explicitly pass; missing/unknown news state blocks.
- A replayed, expired, or reused nonce is rejected.
- REAL, contest, and unknown account modes are rejected.
- Missing stop-loss, risk above 2%, daily loss at/above 2%, insufficient margin, or minimum-lot overshoot rejects the order.
- Restarting either process does not restore a pending authorization.
- Default configuration produces no orders.

## Explicit non-goals
- No Cloudflare-to-Windows filesystem writes.
- No credentials in GitHub source, browser JavaScript, or chat.
- No real-money execution.
- No claim of unattended/24-hour operation until desktop/VPS uptime, monitoring, recovery, and broker-side behavior have been tested.
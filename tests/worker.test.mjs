import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";

const ORIGIN = "https://dadaxonovtolibjon11-art.github.io";
const TOKEN = "unit-test-bridge-token";

function request(path, { method = "GET", body, token, origin = ORIGIN } = {}) {
  const headers = new Headers();
  if (origin) headers.set("Origin", origin);
  if (token) headers.set("Authorization", "Bearer " + token);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  return new Request("https://worker.test" + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

async function call(path, options, env = {}) {
  const response = await worker.fetch(request(path, options), env);
  return { response, data: await response.json() };
}

test("health endpoint is explicit that order execution is disabled", async () => {
  const { response, data } = await call("/health");
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.trading_enabled, false);
  assert.equal(data.mt5_bridge_connected, false);
});

test("health reports configured bindings without exposing their values", async () => {
  const kv = { get: async () => null };
  const { response, data } = await call("/health", {}, {
    MT5_DATA: kv,
    MT5_BRIDGE_TOKEN: TOKEN,
    OPENROUTER_API_KEY: "not-a-real-key"
  });
  assert.equal(response.status, 200);
  assert.equal(data.kv_configured, true);
  assert.equal(data.bridge_token_configured, true);
  assert.equal(data.ai_configured, true);
  assert.equal(JSON.stringify(data).includes(TOKEN), false);
  assert.equal(JSON.stringify(data).includes("not-a-real-key"), false);
  assert.equal(data.trading_enabled, false);
});

test("AI status never exposes the configured API secret", async () => {
  const secret = "do-not-leak-this-secret";
  const { response, data } = await call("/api/ai-status", {}, {
    OPENROUTER_API_KEY: secret
  });
  assert.equal(response.status, 200);
  assert.equal(data.configured, true);
  assert.equal(JSON.stringify(data).includes(secret), false);
});

test("bridge rejects missing and incorrect bearer tokens", async () => {
  const env = { MT5_BRIDGE_TOKEN: TOKEN, MT5_DATA: { put: async () => {} } };
  const missing = await call("/api/mt5-symbols-push", {
    method: "POST", body: { symbols: [] }
  }, env);
  const wrong = await call("/api/mt5-symbols-push", {
    method: "POST", token: "wrong", body: { symbols: [] }
  }, env);
  assert.equal(missing.response.status, 401);
  assert.equal(wrong.response.status, 401);
});

test("authenticated bridge fails closed when KV is not configured", async () => {
  const { response, data } = await call("/api/mt5-symbols-push", {
    method: "POST", token: TOKEN, body: { symbols: [] }
  }, { MT5_BRIDGE_TOKEN: TOKEN });
  assert.equal(response.status, 503);
  assert.equal(data.ok, false);
});

test("invalid symbol payload is rejected before storage", async () => {
  let writes = 0;
  const env = {
    MT5_BRIDGE_TOKEN: TOKEN,
    MT5_DATA: { put: async () => { writes++; } }
  };
  const { response } = await call("/api/mt5-symbols-push", {
    method: "POST", token: TOKEN, body: { symbols: "XAUUSD" }
  }, env);
  assert.equal(response.status, 400);
  assert.equal(writes, 0);
});

test("legacy trading routes remain disabled", async () => {
  for (const path of ["/api/gold-ai-analyze", "/api/market", "/api/ai-analyze"]) {
    const { response, data } = await call(path, { method: "POST" });
    assert.equal(response.status, 410);
    assert.equal(data.trading_enabled, false);
  }
});

test("unknown routes return 404 and allowed web origin receives CORS", async () => {
  const { response } = await call("/not-a-route");
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});

test("untrusted web origins are not reflected in CORS", async () => {
  const { response } = await call("/health", { origin: "https://attacker.invalid" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
});

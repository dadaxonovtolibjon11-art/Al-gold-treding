const ALLOWED_ORIGIN = "https://dadaxonovtolibjon11-art.github.io";
const MODULES = [
  ["Trend AI", "Evaluate multi-timeframe trend, EMA50/EMA200 structure and slope."],
  ["Scalping AI", "Evaluate short-term momentum, candle timing and scalping conditions."],
  ["News AI", "Analyze only supplied economic headlines and event data; if missing, say news data is missing."],
  ["Technical AI", "Evaluate supplied RSI, MACD, support and resistance values."],
  ["Price Action AI", "Evaluate supplied candle structure, breakouts and rejection."],
  ["Volatility AI", "Evaluate supplied ATR, spread and abnormal volatility."],
  ["Risk Guard AI", "Look for reasons to avoid a trade; prioritize capital protection."]
];

function cors(origin) {
  const allowed = origin === ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "null",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
  });
}
async function runOpenRouter(env, module, task, snapshot) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + env.OPENROUTER_API_KEY,
      "Content-Type": "application/json",
      "HTTP-Referer": ALLOWED_ORIGIN,
      "X-Title": "AL GOLD AI"
    },
    body: JSON.stringify({
      model: env.OPENROUTER_MODEL || "openrouter/free",
      temperature: 0.1,
      max_tokens: 350,
      messages: [
        { role: "system", content: "You are a cautious XAUUSD analysis module. Use only the supplied snapshot. Never invent prices, indicators, news or events. Never claim certainty and never place orders. Return concise JSON with direction (BUY/SELL/WAIT), confidence (0-100), and reason. If data is missing, return WAIT and explain." },
        { role: "user", content: "Module: " + module + "\nTask: " + task + "\nSnapshot: " + JSON.stringify(snapshot) }
      ]
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || ("OpenRouter HTTP " + response.status));
  return data.choices?.[0]?.message?.content || "No model response";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (origin !== ALLOWED_ORIGIN) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (origin && origin !== ALLOWED_ORIGIN) return json({ ok: false, error: "origin_not_allowed" }, 403, origin);

    if (url.pathname === "/api/ai-status" && request.method === "GET") {
      return json({ ok: true, provider: "OpenRouter", configured: Boolean(env.OPENROUTER_API_KEY),
        model: env.OPENROUTER_MODEL || "openrouter/free", modules: MODULES.length }, 200, origin);
    }

    if (url.pathname === "/api/ai-analyze" && request.method === "POST") {
      if (!env.OPENROUTER_API_KEY) return json({ ok: false, error: "openrouter_key_missing",
        message: "Cloudflare Worker Secrets ichida OPENROUTER_API_KEY sozlanmagan." }, 503, origin);
      let payload;
      try { payload = await request.json(); } catch { return json({ ok: false, error: "invalid_json" }, 400, origin); }
      const snapshot = payload?.snapshot;
      if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
        return json({ ok: false, error: "market_snapshot_required",
          message: "Avval MT5 bridge orqali real bozor snapshoti kerak." }, 400, origin);
      }
      const active = Array.isArray(payload.active_modules) ? payload.active_modules : MODULES.map(x => x[0]);
      const selected = MODULES.filter(x => active.includes(x[0]));
      const results = await Promise.all(selected.map(async ([name, task]) => {
        try { return { module: name, available: true, model: env.OPENROUTER_MODEL || "openrouter/free",
          analysis: await runOpenRouter(env, name, task, snapshot) }; }
        catch (error) { return { module: name, available: false, error: String(error.message || error).slice(0, 240) }; }
      }));
      return json({ ok: true, provider: "OpenRouter", requested_modules: selected.length,
        available_modules: results.filter(x => x.available).length, results,
        execution_enabled: false,
        notice: "AI xulosalari tahlil uchun. Bu avtomatik order yoki kafolatlangan signal emas." }, 200, origin);
    }

    if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405, origin);
    if (![ "/health", "/api/health", "/api/market", "/api/analyze" ].includes(url.pathname))
      return json({ ok: false, error: "not_found" }, 404, origin);

    if (!env.MT5_BRIDGE_URL || !env.MT5_BRIDGE_TOKEN) {
      return json({
        ok: url.pathname === "/health" || url.pathname === "/api/health",
        service: "AL GOLD AI Cloudflare gateway",
        bridge_connected: false, market_data: "unavailable", execution_enabled: false,
        openrouter_configured: Boolean(env.OPENROUTER_API_KEY),
        message: "MT5 bridge is not configured. No live broker feed or orders are active."
      }, url.pathname === "/health" || url.pathname === "/api/health" ? 200 : 503, origin);
    }
    const path = url.pathname === "/health" ? "/api/health" : url.pathname;
    const base = env.MT5_BRIDGE_URL.replace(/\\/+$/, "");
    try {
      const upstream = await fetch(base + path + url.search, {
        method: "GET",
        headers: { "Authorization": "Bearer " + env.MT5_BRIDGE_TOKEN },
        signal: AbortSignal.timeout(10000), redirect: "manual"
      });
      if (upstream.status >= 300 && upstream.status < 400) return json({ ok: false, error: "bridge_redirect_blocked" }, 502, origin);
      return new Response(await upstream.text(), { status: upstream.status,
        headers: { ...cors(origin), "Content-Type": upstream.headers.get("Content-Type") || "application/json",
          "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    } catch {
      return json({ ok: false, bridge_connected: false, execution_enabled: false, error: "bridge_unreachable" }, 502, origin);
    }
  }
};

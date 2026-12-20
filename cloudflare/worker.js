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
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? origin : "null",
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
  const model = env.OPENROUTER_MODEL || "openrouter/free";
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + env.OPENROUTER_API_KEY,
      "HTTP-Referer": ALLOWED_ORIGIN,
      "X-Title": "AL GOLD AI"
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 350,
      messages: [
        { role: "system", content:
          "You are one cautious independent XAUUSD analysis module. Use only the supplied market snapshot. Never invent prices, indicators, news or events. Never claim certainty, promise profit, or place orders. Return concise plain text in Uzbek with direction BUY, SELL or WAIT, confidence 0-100, and evidence/reason. Missing or stale data means WAIT. This is analysis, not financial advice."
        },
        { role: "user", content:
          "Module: " + module + "\nTask: " + task + "\nSnapshot: " + JSON.stringify(snapshot)
        }
      ]
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || ("OpenRouter HTTP " + response.status));
  const answer = data.choices?.[0]?.message?.content;
  const result = typeof answer === "string" ? answer.trim() :
    Array.isArray(answer) ? answer.map(x => x.text || "").join("\n").trim() : "";
  if (!result) throw new Error("OpenRouter returned no analysis");
  return result;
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

    if (url.pathname === "/health" || url.pathname === "/api/health") {
      return json({
        ok: true, service: "AL GOLD AI Cloudflare gateway",
        provider: "OpenRouter", ai_configured: Boolean(env.OPENROUTER_API_KEY),
        model: env.OPENROUTER_MODEL || "openrouter/free",
        bridge_connected: Boolean(env.MT5_BRIDGE_URL && env.MT5_BRIDGE_TOKEN),
        execution_enabled: false,
        message: "AI gateway status only; broker feed and order execution require a separately configured MT5 bridge."
      }, 200, origin);
    }

    if (url.pathname === "/api/ai-status" && request.method === "GET") {
      return json({ ok: true, provider: "OpenRouter", configured: Boolean(env.OPENROUTER_API_KEY),
        model: env.OPENROUTER_MODEL || "openrouter/free", modules: MODULES.length,
        execution_enabled: false }, 200, origin);
    }

    if (url.pathname === "/api/ai-analyze" && request.method === "POST") {
      if (!env.OPENROUTER_API_KEY) return json({ ok: false, error: "openrouter_key_missing",
        message: "Cloudflare Worker Secrets ichida OPENROUTER_API_KEY sozlanmagan." }, 503, origin);
      let payload;
      try { payload = await request.json(); } catch { return json({ ok: false, error: "invalid_json" }, 400, origin); }
      const snapshot = payload?.snapshot;
      if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot) ||
          snapshot.symbol !== "XAUUSD" || !Array.isArray(snapshot.bars) || snapshot.bars.length < 20) {
        return json({ ok: false, error: "valid_market_snapshot_required",
          message: "AI tahlili uchun MT5 bridge orqali kamida 20 ta haqiqiy XAUUSD sham ma'lumoti kerak." }, 400, origin);
      }
      const active = Array.isArray(payload.active_modules) ? payload.active_modules : MODULES.map(x => x[0]);
      const selected = MODULES.filter(x => active.includes(x[0]));
      if (!selected.length) return json({ ok: false, error: "no_active_modules" }, 400, origin);
      const results = await Promise.all(selected.map(async ([name, task]) => {
        try { return { module: name, available: true, model: env.OPENROUTER_MODEL || "openrouter/free",
          analysis: await runOpenRouter(env, name, task, snapshot) }; }
        catch (error) { return { module: name, available: false, error: String(error.message || error).slice(0, 240) }; }
      }));
      const available = results.filter(x => x.available).length;
      return json({ ok: true, provider: "OpenRouter", requested_modules: selected.length,
        available_modules: available, results, execution_enabled: false,
        consensus: "Avtomatik umumiy signal hozircha chiqarilmaydi: barcha modullar javobi va risk qoidalari tekshirilishi kerak.",
        notice: "AI xulosalari faqat tahlil uchun. Avtomatik order ijrosi o‘chiq." }, 200, origin);
    }

    if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405, origin);
    if (!["/api/market", "/api/analyze", "/api/quotes", "/api/candles"].includes(url.pathname))
      return json({ ok: false, error: "not_found" }, 404, origin);
    if (!env.MT5_BRIDGE_URL || !env.MT5_BRIDGE_TOKEN) {
      return json({ ok: false, bridge_connected: false, execution_enabled: false,
        error: "bridge_not_configured",
        message: "MT5 bridge hali sozlanmagan. Sun'iy narx yoki sham ma'lumoti qaytarilmaydi." }, 503, origin);
    }
    const base = env.MT5_BRIDGE_URL.replace(/\/+$/, "");
    try {
      const upstream = await fetch(base + url.pathname + url.search, {
        method: "GET",
        headers: { "Authorization": "Bearer " + env.MT5_BRIDGE_TOKEN },
        signal: AbortSignal.timeout(10000), redirect: "manual"
      });
      if (upstream.status >= 300 && upstream.status < 400)
        return json({ ok: false, error: "bridge_redirect_blocked" }, 502, origin);
      return new Response(await upstream.text(), { status: upstream.status,
        headers: { ...cors(origin), "Content-Type": upstream.headers.get("Content-Type") || "application/json",
          "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    } catch {
      return json({ ok: false, bridge_connected: false, execution_enabled: false,
        error: "bridge_unreachable" }, 502, origin);
    }
  }
};

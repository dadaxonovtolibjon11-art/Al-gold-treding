const ALLOWED_ORIGINS = new Set([
  "https://dadaxonovtolibjon11-art.github.io",
  "http://localhost:8788",
  "http://127.0.0.1:8788"
]);

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin) ? origin : "https://dadaxonovtolibjon11-art.github.io";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin) }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "AL GOLD AI API",
        bridge_connected: false,
        ai_configured: Boolean(env.OPENROUTER_API_KEY),
        note: "MT5 market bridge is not configured; trading endpoints remain disabled."
      }, 200, origin);
    }

    if (url.pathname === "/api/ai-status" && request.method === "GET") {
      return json({
        configured: Boolean(env.OPENROUTER_API_KEY),
        model: env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
        modules: 7,
        test_endpoint: "/api/ai-test"
      }, 200, origin);
    }

    if (url.pathname === "/api/ai-test" && request.method === "POST") {
      if (!env.OPENROUTER_API_KEY) {
        return json({ ok: false, configured: false, message: "Cloudflare Worker secret OPENROUTER_API_KEY topilmadi." }, 503, origin);
      }

      const model = env.OPENROUTER_MODEL || "openai/gpt-4o-mini";
      try {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + env.OPENROUTER_API_KEY,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://dadaxonovtolibjon11-art.github.io/Al-gold-treding/",
            "X-Title": "AL GOLD AI"
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: "You are a connectivity test. Reply with exactly: AL GOLD AI OpenRouter connection OK." },
              { role: "user", content: "Test connection. Do not provide trading advice." }
            ],
            max_tokens: 24,
            temperature: 0
          })
        });

        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          const detail = payload?.error?.message || "OpenRouter API returned HTTP " + response.status;
          return json({ ok: false, configured: true, model, message: detail }, 502, origin);
        }

        const answer = payload?.choices?.[0]?.message?.content || "";
        return json({ ok: Boolean(answer), configured: true, model, message: answer || "OpenRouter javobi bo‘sh qaytdi." }, 200, origin);
      } catch (error) {
        return json({ ok: false, configured: true, model, message: "OpenRouter bilan aloqa xatosi." }, 502, origin);
      }
    }

    if (url.pathname === "/api/binance/klines" && request.method === "GET") {
      const symbol = (url.searchParams.get("symbol") || "BTCUSDT").toUpperCase();
      const interval = url.searchParams.get("interval") || "15m";
      const allowedSymbols = new Set(["BTCUSDT"]);
      const allowedIntervals = new Set(["1m", "5m", "15m", "1h", "4h", "1d"]);
      if (!allowedSymbols.has(symbol) || !allowedIntervals.has(interval)) {
        return json({ ok: false, message: "Faqat BTCUSDT va ruxsat etilgan timeframe ishlaydi." }, 400, origin);
      }
      const requestedLimit = Number(url.searchParams.get("limit") || 200);
      const limit = Number.isFinite(requestedLimit) ? Math.max(50, Math.min(500, Math.floor(requestedLimit))) : 200;
      try {
        const endpoint = "https://api.binance.com/api/v3/klines?symbol=" + symbol +
          "&interval=" + interval + "&limit=" + limit;
        const response = await fetch(endpoint, { headers: { "Accept": "application/json" } });
        const payload = await response.json().catch(() => []);
        if (!response.ok || !Array.isArray(payload)) {
          return json({ ok: false, message: "Binance bozor ma’lumotini qaytarmadi.", upstream_status: response.status }, 502, origin);
        }
        const bars = payload.map(k => ({
          time: Math.floor(k[0] / 1000),
          open: Number(k[1]), high: Number(k[2]), low: Number(k[3]),
          close: Number(k[4]), volume: Number(k[5]),
          close_time: Math.floor(k[6] / 1000)
        }));
        return json({ ok: true, source: "Binance public market data", symbol, interval, count: bars.length, bars }, 200, origin);
      } catch (error) {
        return json({ ok: false, message: "Binance bilan vaqtinchalik aloqa xatosi." }, 502, origin);
      }
    }

    if (url.pathname === "/api/market" || url.pathname === "/api/ai-analyze") {
      return json({
        ok: false,
        bridge_connected: false,
        message: "MT5 market bridge hali ulanmagan. Sun’iy yoki mijoz yuborgan narxlar asosida tahlil bajarilmaydi."
      }, 503, origin);
    }

    return json({ ok: false, message: "Not found" }, 404, origin);
  }
};

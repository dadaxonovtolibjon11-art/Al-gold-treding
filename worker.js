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

    if (url.pathname === "/api/btc-ai-analyze" && request.method === "POST") {
      if (!env.OPENROUTER_API_KEY) {
        return json({ ok: false, message: "OPENROUTER_API_KEY secret sozlanmagan." }, 503, origin);
      }
      let body = {};
      try { body = await request.json(); } catch {
        return json({ ok: false, message: "JSON so‘rov noto‘g‘ri." }, 400, origin);
      }
      const allowedModules = new Set([
        "Trend AI", "Scalping AI", "News AI", "Technical AI",
        "Price Action AI", "Volatility AI", "Risk Guard AI"
      ]);
      const activeModules = Array.isArray(body.active_modules)
        ? body.active_modules.filter(x => allowedModules.has(x)).slice(0, 7)
        : ["Trend AI", "Technical AI", "Price Action AI", "Risk Guard AI"];
      if (!activeModules.length) {
        return json({ ok: false, message: "Kamida bitta ruxsat etilgan modulni tanlang." }, 400, origin);
      }
      try {
        const interval = ["1m", "5m", "15m", "1h", "4h", "1d"].includes(body.interval) ? body.interval : "15m";
        const endpoint = "https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=" + interval + "&limit=200";
        const marketResponse = await fetch(endpoint, { headers: { "Accept": "application/json" } });
        const candles = await marketResponse.json().catch(() => []);
        if (!marketResponse.ok || !Array.isArray(candles) || candles.length < 50) {
          return json({ ok: false, message: "Binance'dan yetarli BTCUSDT sham ma’lumoti olinmadi." }, 502, origin);
        }
        const bars = candles.map(k => ({
          time: Math.floor(k[0] / 1000), open: Number(k[1]), high: Number(k[2]),
          low: Number(k[3]), close: Number(k[4]), volume: Number(k[5])
        }));
        const last = bars[bars.length - 1];
        const previous = bars[bars.length - 2];
        const prompt = {
          symbol: "BTCUSDT", timeframe: interval, source: "Binance public spot candles",
          latest_price: last.close,
          latest_candle_change_percent: previous.close ? Number(((last.close - previous.close) / previous.close * 100).toFixed(3)) : 0,
          candles: bars.slice(-100),
          requested_modules: activeModules
        };
        const aiResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + env.OPENROUTER_API_KEY,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://dadaxonovtolibjon11-art.github.io/Al-gold-treding/",
            "X-Title": "AL GOLD AI"
          },
          body: JSON.stringify({
            model: env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
            messages: [
              { role: "system", content: "You are a cautious market-analysis assistant. Analyze only the supplied real Binance BTCUSDT candles. Do not invent news, prices, indicators, or future certainty. This is analysis only: never claim to place orders. Return valid JSON with a results array; each item must have module, bias (bullish/bearish/neutral), confidence (0-100), analysis, invalidation, and risk_note. If evidence is weak, say neutral and low confidence. Scalping analysis must mention spread, fees, slippage and timeframe limitations. News AI must say live news was not supplied and must not fabricate news." },
              { role: "user", content: "Analyze this market snapshot independently for each requested module. Return JSON only. " + JSON.stringify(prompt) }
            ],
            response_format: { type: "json_object" },
            max_tokens: 1400,
            temperature: 0.1
          })
        });
        const aiPayload = await aiResponse.json().catch(() => ({}));
        if (!aiResponse.ok) {
          return json({ ok: false, message: aiPayload?.error?.message || "OpenRouter tahlil so‘rovini bajarmadi." }, 502, origin);
        }
        const content = aiPayload?.choices?.[0]?.message?.content || "";
        let analysis;
        try { analysis = JSON.parse(content); } catch {
          return json({ ok: false, message: "AI javobi JSON formatida kelmadi." }, 502, origin);
        }
        const results = Array.isArray(analysis.results) ? analysis.results.filter(x => activeModules.includes(x.module)) : [];
        return json({
          ok: results.length > 0, symbol: "BTCUSDT", interval, source: "Binance public market data",
          latest_price: last.close, available_modules: results.length,
          requested_modules: activeModules.length, results,
          trading_enabled: false, note: "Faqat tahlil. Brokerga order yuborilmaydi."
        }, 200, origin);
      } catch (error) {
        return json({ ok: false, message: "Bozor yoki AI xizmatiga ulanishda vaqtinchalik xato." }, 502, origin);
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

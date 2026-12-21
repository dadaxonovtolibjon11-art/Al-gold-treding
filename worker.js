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

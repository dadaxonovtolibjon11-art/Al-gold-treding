const ALLOWED_ORIGIN = "https://dadaxonovtolibjon11-art.github.io";

function cors(origin) {
  const allowed = origin === ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "null",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      if (origin !== ALLOWED_ORIGIN) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors(origin) });
    }

    if (origin && origin !== ALLOWED_ORIGIN) {
      return json({ ok: false, error: "origin_not_allowed" }, 403, origin);
    }

    if (request.method !== "GET") {
      return json({ ok: false, error: "method_not_allowed" }, 405, origin);
    }

    if (!["/api/health", "/api/market", "/api/analyze"].includes(url.pathname)) {
      return json({ ok: false, error: "not_found" }, 404, origin);
    }

    // Without a separately hosted, HTTPS MT5 bridge, never pretend that
    // broker data is connected. The free Worker itself is not an MT5 terminal.
    if (!env.MT5_BRIDGE_URL || !env.MT5_BRIDGE_TOKEN) {
      return json({
        ok: url.pathname === "/api/health",
        service: "AL GOLD AI Cloudflare gateway",
        bridge_connected: false,
        market_data: "unavailable",
        execution_enabled: false,
        message: "MT5 bridge is not configured. No live broker feed or orders are active."
      }, url.pathname === "/api/health" ? 200 : 503, origin);
    }

    const base = env.MT5_BRIDGE_URL.replace(/\/+$/, "");
    const target = base + url.pathname + url.search;

    try {
      const upstream = await fetch(target, {
        method: "GET",
        headers: { "Authorization": "Bearer " + env.MT5_BRIDGE_TOKEN },
        signal: AbortSignal.timeout(10000),
        redirect: "manual"
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        return json({ ok: false, error: "bridge_redirect_blocked" }, 502, origin);
      }

      const body = await upstream.text();
      return new Response(body, {
        status: upstream.status,
        headers: {
          ...cors(origin),
          "Content-Type": upstream.headers.get("Content-Type") || "application/json",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    } catch {
      return json({
        ok: false,
        bridge_connected: false,
        execution_enabled: false,
        error: "bridge_unreachable"
      }, 502, origin);
    }
  }
};

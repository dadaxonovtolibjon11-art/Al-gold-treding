/**
 * AL GOLD AI — Cloudflare Worker gateway (starter)
 *
 * Configure Worker secrets/vars:
 *   BRIDGE_URL       = HTTPS base URL of your own MT5 bridge service
 *   BRIDGE_TOKEN     = long random secret shared only with the bridge
 *   ALLOWED_ORIGIN   = https://dadaxonovtolibjon11-art.github.io
 *
 * IMPORTANT:
 * Cloudflare Workers do not run MetaTrader 5. BRIDGE_URL must point to a
 * separately hosted MT5 terminal/EA or broker-approved integration.
 * Never expose BRIDGE_TOKEN in browser code or GitHub.
 */
const ALLOWED_PATHS = new Set([
  "/health",
  "/api/session",
  "/api/account",
  "/api/quotes",
  "/api/candles",
  "/api/positions",
  "/api/orders"
]);

function cors(origin, allowed) {
  const ok = origin === allowed;
  return {
    "Access-Control-Allow-Origin": ok ? origin : "null",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOWED_ORIGIN || "";
    const headers = cors(origin, allowed);

    if (request.method === "OPTIONS") {
      if (origin !== allowed) return new Response("Origin not allowed", { status: 403 });
      return new Response(null, { status: 204, headers });
    }
    if (origin !== allowed) return new Response("Origin not allowed", { status: 403, headers });
    if (!["GET", "POST"].includes(request.method)) {
      return new Response("Method not allowed", { status: 405, headers });
    }

    const url = new URL(request.url);
    if (!ALLOWED_PATHS.has(url.pathname)) {
      return new Response("Not found", { status: 404, headers });
    }

    if (url.pathname === "/health" && !env.BRIDGE_URL) {
      return Response.json({
        ok: true,
        gateway: "online",
        mt5Bridge: "not_configured",
        message: "Cloudflare gateway ishlayapti, MT5 terminal bridge hali ulanmagan."
      }, { headers });
    }

    if (!env.BRIDGE_URL || !env.BRIDGE_TOKEN) {
      return Response.json({
        ok: false,
        error: "bridge_not_configured",
        message: "MT5 bridge URL va secret sozlanmagan."
      }, { status: 503, headers });
    }

    const target = new URL(url.pathname + url.search, env.BRIDGE_URL);
    const forwardHeaders = new Headers({ "Authorization": "Bearer " + env.BRIDGE_TOKEN });
    if (request.method === "POST") {
      forwardHeaders.set("Content-Type", "application/json");
    }

    // Do not log or persist credentials or request bodies.
    const init = { method: request.method, headers: forwardHeaders };
    if (request.method === "POST") init.body = await request.text();

    try {
      const upstream = await fetch(target.toString(), init);
      const responseHeaders = new Headers(headers);
      responseHeaders.set("Content-Type", upstream.headers.get("Content-Type") || "application/json");
      return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders
      });
    } catch {
      return Response.json({
        ok: false,
        error: "bridge_unreachable",
        message: "MT5 bridge serveriga ulanib bo‘lmadi."
      }, { status: 502, headers });
    }
  }
};

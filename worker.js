const BASE = "https://api.fugle.tw/marketdata/v1.0/stock";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*"
    }
  });
}

function validSymbol(value) {
  return typeof value === "string" && /^\d{4,6}[A-Z]?$/.test(value);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "Content-Type"
      }});
    }

    if (url.pathname === "/api/health") {
      const hasBinding = Object.prototype.hasOwnProperty.call(env, "FUGLE_API_KEY");
      const keyValue = env.FUGLE_API_KEY;
      return json({
        ok: true,
        fugleKeyConfigured: typeof keyValue === "string" && keyValue.length > 0,
        fugleKeyPresent: hasBinding,
        fugleKeyType: typeof keyValue,
        fugleKeyNonEmpty: typeof keyValue === "string" && keyValue.length > 0
      });
    }

    if (url.pathname.startsWith("/api/market/tw/")) {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      if (!env.FUGLE_API_KEY) return json({ error: "FUGLE_API_KEY 尚未設定在 Worker Secret" }, 503);

      const symbol = url.searchParams.get("symbol") || "2449";
      if (!validSymbol(symbol)) return json({ error: "股票代號格式不正確" }, 400);

      let endpoint;
      if (url.pathname === "/api/market/tw/quote") {
        endpoint = `intraday/quote/${encodeURIComponent(symbol)}`;
      } else if (url.pathname === "/api/market/tw/bars") {
        const interval = url.searchParams.get("interval") || "1d";
        const timeframe = ({ "1d": "D", "1w": "W", "1m": "M" })[interval];
        if (!timeframe) return json({ error: "interval 僅支援 1d、1w、1m" }, 400);
        const to = new Date();
        const from = new Date(to);
        from.setUTCDate(from.getUTCDate() - 330);
        const fmt = d => d.toISOString().slice(0, 10);
        endpoint = `historical/candles/${encodeURIComponent(symbol)}?from=${fmt(from)}&to=${fmt(to)}&timeframe=${timeframe}&sort=asc`;
      } else {
        return json({ error: "Unknown API route" }, 404);
      }

      try {
        const upstream = await fetch(`${BASE}/${endpoint}`, {
          headers: { "X-API-KEY": env.FUGLE_API_KEY, "accept": "application/json" }
        });
        const body = await upstream.text();
        return new Response(body, {
          status: upstream.status,
          headers: {
            "content-type": upstream.headers.get("content-type") || "application/json",
            "cache-control": "no-store"
          }
        });
      } catch (error) {
        return json({ error: "無法連線至 Fugle 行情服務" }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  }
};

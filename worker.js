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


    if (url.pathname === "/api/global/markets") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      const symbols = [
        { id: "spx", name: "S&P 500", ticker: "^GSPC" },
        { id: "nasdaq", name: "NASDAQ 100", ticker: "^NDX" },
        { id: "tw", name: "台灣加權指數", ticker: "^TWII" },
        { id: "sox", name: "費城半導體", ticker: "^SOX" },
        { id: "vix", name: "VIX", ticker: "^VIX" },
        { id: "dxy", name: "美元指數", ticker: "DX-Y.NYB" }
      ];
      const results = await Promise.all(symbols.map(async item => {
        try {
          const endpoint = new URL("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(item.ticker));
          endpoint.search = "range=5d&interval=1d";
          const upstream = await fetch(endpoint, {
            headers: { "accept": "application/json", "user-agent": "Mozilla/5.0 AI-STOCK-PRO/2.0" },
            cf: { cacheTtl: 60, cacheEverything: true }
          });
          if (!upstream.ok) throw new Error("上游行情服務回應 " + upstream.status);
          const payload = await upstream.json();
          const result = payload?.chart?.result?.[0];
          if (!result?.meta) throw new Error(payload?.chart?.error?.description || "沒有行情資料");
          const meta = result.meta;
          const price = Number(meta.regularMarketPrice);
          const previous = Number(meta.chartPreviousClose ?? meta.previousClose);
          if (!Number.isFinite(price)) throw new Error("目前沒有有效報價");
          const change = Number.isFinite(previous) ? price - previous : null;
          const closes = (result.indicators?.quote?.[0]?.close || []).filter(value => Number.isFinite(Number(value))).map(Number);
          const firstClose = closes.length > 1 ? closes[0] : null;
          const fiveDayChangePercent = firstClose && firstClose !== 0 ? (price / firstClose - 1) * 100 : null;
          return {
            id: item.id, name: item.name, ticker: item.ticker,
            price, previousClose: Number.isFinite(previous) ? previous : null,
            change, changePercent: Number.isFinite(previous) && previous !== 0 ? change / previous * 100 : null,
            fiveDayChangePercent,
            currency: meta.currency || "", exchange: meta.exchangeName || "",
            marketTime: meta.regularMarketTime || null, marketState: meta.marketState || "UNKNOWN",
            source: "Yahoo Finance"
          };
        } catch (error) {
          return { id: item.id, name: item.name, ticker: item.ticker, error: error.message, source: "Yahoo Finance" };
        }
      }));
      return json({ ok: true, source: "Yahoo Finance", fetchedAt: new Date().toISOString(), delayed: true, data: results });
    }

    if (url.pathname === "/api/global/news") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      const feeds = [
        { category: "美股／總經", query: "(Federal Reserve OR Fed OR inflation OR US economy OR Wall Street) when:7d" },
        { category: "AI／半導體", query: "(NVIDIA OR TSMC OR semiconductor OR AI chip OR AI server) when:7d" },
        { category: "台股／產業", query: "(台股 OR 台灣股市 OR 台積電 OR 半導體 OR AI伺服器) when:7d" }
      ];
      const decode = value => value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();
      const tag = (xml, name) => {
        const match = xml.match(new RegExp("<(?:[\\w.-]+:)?" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?" + name + ">", "i"));
        return match ? decode(match[1]) : "";
      };
      const results = await Promise.all(feeds.map(async feed => {
        try {
          const feedUrl = new URL("https://news.google.com/rss/search");
          feedUrl.searchParams.set("q", feed.query);
          feedUrl.searchParams.set("hl", "zh-TW");
          feedUrl.searchParams.set("gl", "TW");
          feedUrl.searchParams.set("ceid", "TW:zh-Hant");
          const response = await fetch(feedUrl, { headers: { "accept": "application/rss+xml, application/xml, text/xml", "user-agent": "Mozilla/5.0 AI-STOCK-PRO/2.0" }, cf: { cacheTtl: 30, cacheEverything: true } });
          if (!response.ok) throw new Error("新聞來源回應 " + response.status);
          const xml = await response.text();
          const blocks = [...xml.matchAll(/<item\\b[^>]*>([\\s\\S]*?)<\\/item>/gi)].map(match => match[1]);
          const items = blocks.map(body => {
            const title = tag(body, "title");
            let link = tag(body, "link");
            if (!link) {
              const linkMatch = body.match(/<link\\b[^>]*href=["']([^"']+)["'][^>]*\\/?\\s*>/i);
              if (linkMatch) link = decode(linkMatch[1]);
            }
            const publishedAt = tag(body, "pubDate") || tag(body, "published") || tag(body, "updated");
            const source = tag(body, "source") || "Google News";
            return { title, link, publishedAt, source, category: feed.category };
          }).filter(item => item.title && /^https?:\\/\\//i.test(item.link));
          return { category: feed.category, count: items.length, items };
        } catch (error) {
          return { category: feed.category, count: 0, error: error.message, items: [] };
        }
      }));
      const seen = new Set();
      const items = results.flatMap(result => result.items).filter(item => {
        const key = item.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()).slice(0, 24);
      return json({ ok: true, source: "Google News RSS", fetchedAt: new Date().toISOString(), items, feeds: results.map(({category,count,error}) => ({category,count,error:error||null})) });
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
